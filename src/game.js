'use strict';
const { rand, pick, shuffle, weighted, token, sameToken } = require('./util');
const { FX, POWERS, FX_IDS, hitText, specialText } = require('./penalties');
const { memoryRound } = require('./questions');
const { makeAwards } = require('./awards');

const LENGTHS = { kort: 10, normaal: 20, lang: 35, marathon: 50 };
const FREQ = { weinig: 5, normaal: 3, veel: 2 };
const AVATARS = ['kerstman', 'kerstvrouw', 'rendier', 'pinguin', 'sneeuwpop', 'monster', 'elf', 'ijsbeer', 'peperkoek', 'kat', 'hond', 'kalkoen', 'engel', 'luiaard', 'aap', 'kabouter', 'uil', 'eenhoorn', 'kerstboom', 'robot'];
const MAX_PLAYERS = 16, TOP = 12, FINALE_MAX = 8, GRACE = 300;
const BOT_NAMES = ['Bot Bas', 'Bot Bep', 'Bot Cor', 'Bot Dirk', 'Bot Fien', 'Bot Gerrit', 'Bot Hanna', 'Bot Ineke', 'Bot Joop', 'Bot Kees', 'Bot Loes', 'Bot Mies', 'Bot Nico', 'Bot Olga', 'Bot Piet', 'Bot Riet'];
const DEFAULTS = { length: 'normaal', time: 25, difficulty: 'gemengd', penalties: true, penFreq: 'normaal', sound: true, music: true, auto: true, finale: true, specials: true, excluded: [], fast: false };

const newStats = () => ({ correct: 0, total: 0, times: [], given: 0, received: 0, blocked: 0, karma: 0, doubles: 0, bet: 0, betWon: 0, cats: {}, maxStreak: 0, worstRank: 0, fastest: 0, exact: 0, hitWhileAhead: 0, survived: 0 });

class Game {
  constructor(code, bank, opts = {}) {
    this.code = code; this.bank = bank; this.scale = opts.scale || 1;
    this.settings = Object.assign({}, DEFAULTS);
    this.players = new Map(); this.sockets = new Set();
    this.hostTokens = new Set(); this.pairToken = token(); this.tvToken = token();
    this.memo = { used: new Set(), cats: [], counts: {} };
    this.created = this.lastSeen = Date.now();
    this.seq = 0; this.paused = false; this.pausedAt = 0; this.autoPaused = false; this.noHumanSince = 0;
    this.phase = 'lobby'; this.phaseNo = 0; this.startedAt = Date.now(); this.endsAt = 0;
    this.r = {}; this.qNo = 0; this.qTotal = 0; this.fin = null; this.forceBoard = false; this.goFinale = false; this.prevAttackers = {}; this.sincePen = 0; this.slotNo = -1; this.plan = [];
    this.timer = setInterval(() => { try { this.tick(); } catch (e) { console.error('tick', this.code, e); this.recover(); } }, opts.tick || 150);
    if (this.timer.unref) this.timer.unref();
  }
  destroy() { clearInterval(this.timer); clearTimeout(this.bt); for (const s of [...this.sockets]) { s.emit('gone', { reason: 'Dit spel is afgelopen of verlopen.' }); s.data.game = null; } this.sockets.clear(); }

  // ---- spelers ----
  list() { return [...this.players.values()]; }
  ranked() {
    return this.list().sort((a, b) => {
      if (this.fin && this.fin.started) { if ((b.id === this.fin.winner) !== (a.id === this.fin.winner)) return b.id === this.fin.winner ? 1 : -1; if (b.level !== a.level) return b.level - a.level; }
      return b.score - a.score || b.stats.correct - a.stats.correct || a.joined - b.joined;
    });
  }
  isOnline(p) { return p.bot || p.conns.size > 0; }
  addPlayer(name, avatar, bot) {
    const others = this.list().map((p) => p.score);
    const p = { id: token().slice(0, 8), token: token(), name, avatar, bot: !!bot, skill: rand(0.35, 0.8), conns: new Set(), score: this.phase === 'lobby' || !others.length ? 0 : Math.min(...others), level: 0, streak: 0, wrong: 0, joined: ++this.seq, stats: newStats(), lastRank: 0, relinkUntil: 0, heavy: false };
    if (this.fin && this.fin.started) p.level = Math.min(...this.list().map((x) => x.level));
    this.players.set(p.id, p); this.push(); return p;
  }
  join(name, avatar) {
    name = cleanName(name);
    if (!name) return { error: 'Vul een naam in van 1 tot 14 tekens.' };
    if (!AVATARS.includes(avatar)) return { error: 'Kies eerst een avatar.' };
    const same = this.list().find((p) => p.name.toLowerCase() === name.toLowerCase());
    if (same) {
      if (!same.bot && same.relinkUntil > Date.now()) {
        same.relinkUntil = 0; same.token = token();
        for (const s of [...same.conns]) { s.emit('kicked', { reason: 'Je speelt nu verder op een ander toestel.' }); same.conns.delete(s); s.data.pid = null; }
        return { player: same };
      }
      return { error: same.bot || this.isOnline(same) ? 'Deze naam is al bezet. Kies een andere naam.' : 'Deze naam is al bezet. Ben jij het zelf? Vraag de host om bij jouw naam op "Ander toestel" te tikken en probeer het dan opnieuw.' };
    }
    if (this.players.size >= MAX_PLAYERS) return { error: 'Dit spel zit vol (maximaal 16 spelers).' };
    if (this.list().some((p) => p.avatar === avatar)) return { error: 'Deze avatar is net gekozen door iemand anders. Kies een andere.', taken: true };
    return { player: this.addPlayer(name, avatar) };
  }
  removePlayer(id, reason) {
    const p = this.players.get(id); if (!p) return;
    this.players.delete(id);
    for (const s of p.conns) { s.emit('kicked', { reason: reason || 'De host heeft je uit het spel gehaald.' }); s.data.pid = null; if (s.data.role === 'player') { this.sockets.delete(s); s.data.game = null; } }
    this.checkAllDone(); this.push();
  }
  addBots(n) {
    for (let i = 0; i < n && this.players.size < MAX_PLAYERS; i++) {
      const names = BOT_NAMES.filter((x) => !this.list().some((p) => p.name.toLowerCase() === x.toLowerCase()));
      const avs = AVATARS.filter((x) => !this.list().some((p) => p.avatar === x));
      this.addPlayer(pick(names), pick(avs), true);
    }
  }
  tvOnline() { for (const s of this.sockets) if (s.data.role === 'tv') return true; return false; }
  hostOnline() { for (const s of this.sockets) if (s.data.isHost) return true; return false; }

  // ---- verloop ----
  dur(sec) { return Math.max(60 * this.scale, sec * 1000 * this.scale * (this.settings.fast ? 0.22 : 1)); }
  setPhase(name, sec, data) {
    this.phase = name; this.phaseNo++; this.startedAt = Date.now(); this.endsAt = sec ? this.startedAt + this.dur(sec) : 0;
    this.done = new Set(); this.d = data || {}; this.waiting = false;
    if (this.paused) this.pausedAt = this.startedAt;
    this.planBots(); this.push();
  }
  tick() {
    const now = Date.now();
    const humans = this.list().some((p) => !p.bot && p.conns.size) || this.hostOnline();
    if (this.phase !== 'lobby' && this.phase !== 'podium') {
      if (!humans) { if (!this.noHumanSince) this.noHumanSince = now; else if (!this.paused && now - this.noHumanSince > 15000) { this.pause(true); } }
      else { this.noHumanSince = 0; if (this.paused && this.autoPaused) this.resume(); }
    }
    if (this.paused) return;
    for (const b of this.botPlan || []) if (!b.ok && now >= b.at) { b.ok = true; const p = this.players.get(b.id); if (p) this.botAct(p); }
    if (this.endsAt && now >= this.endsAt + (this.phase === 'question' ? GRACE * this.scale : 0)) {
      if (!this.settings.auto && ['reveal', 'scoreboard', 'tree'].includes(this.phase)) {
        if (this.hostOnline()) this.hostGone = 0; else if (!this.hostGone) this.hostGone = now;
        if (!(this.hostGone && now - this.hostGone > 30000)) { if (!this.waiting) { this.waiting = true; this.push(); } return; }
      }
      this.advance();
    }
  }
  recover() { try { if (this.fin && this.fin.started) this.endGame(); else this.nextSlot(); } catch (e) { console.error('herstel mislukt', e); } }
  pause(auto) { if (this.paused || this.phase === 'lobby' || this.phase === 'podium') return; this.paused = true; this.autoPaused = !!auto; this.pausedAt = Date.now(); this.push(); }
  resume() {
    if (!this.paused) return;
    const d = Date.now() - this.pausedAt; this.paused = false; this.autoPaused = false;
    this.startedAt += d; if (this.endsAt) this.endsAt += d; (this.botPlan || []).forEach((b) => { b.at += d; }); this.push();
  }
  start() {
    if (this.phase !== 'lobby') return 'Het spel is al begonnen.';
    if (this.players.size < 1) return 'Er doet nog niemand mee.';
    if (this.players.size < 2) return 'Je hebt minstens 2 spelers nodig. Voeg eventueel een bot toe.';
    this.fin = null; this.qNo = 0; this.slotNo = -1; this.sincePen = 0; this.lastHit = {}; this.prevAttackers = {}; this.goFinale = false; this.forceBoard = false;
    this.list().forEach((p) => { p.score = 0; p.level = 0; p.streak = 0; p.wrong = 0; p.stats = newStats(); p.lastRank = 0; p.heavy = false; });
    this.board = null; this.plan = this.makePlan(); this.qTotal = this.plan.length;
    this.setPhase('intro', 9 + Math.min(6, this.players.size * 0.5));
  }
  makePlan() {
    const n = LENGTHS[this.settings.length] || 20, plan = Array(n).fill('normaal');
    if (!this.settings.specials) return plan;
    let bag = [];
    const next = () => { if (!bag.length) bag = shuffle(['waarnietwaar', 'schatten', 'stemmen', 'dubbel', 'inzet', 'volgorde', 'geheugen', 'verrassing', 'generatie']); return bag.pop(); };
    for (let i = 2; i < n; i += 2) { const k = next(); if (k === 'generatie') { if (i + 1 < n) { plan[i] = 'jong'; plan[i + 1] = 'oud'; i++; } } else plan[i] = k; }
    return plan;
  }
  nextSlot() {
    if (this.goFinale) return this.startFinale();
    this.slotNo++;
    if (this.slotNo >= this.plan.length) return this.settings.finale ? this.startFinale() : this.endGame();
    this.qNo = this.slotNo + 1;
    const kind = this.plan[this.slotNo];
    this.r = { kind, answers: new Map(), fx: {}, offers: {}, picks: {}, stakes: {}, votes: {} };
    if (kind === 'stemmen') {
      this.r.cats = this.bank.voteCats(this.memo, this.settings.excluded);
      if (this.r.cats.length === 4) return this.setPhase('vote', 15);
    }
    this.loadQuestion();
  }
  loadQuestion(category) {
    const r = this.r, k = r.kind, o = { type: 'meerkeuze', difficulty: this.settings.difficulty, excluded: this.settings.excluded, category };
    if (k === 'geheugen') r.q = memoryRound();
    else {
      if (['waarnietwaar', 'schatten', 'volgorde'].includes(k)) o.type = k;
      if (k === 'jong' || k === 'oud') o.group = k;
      else if (o.type === 'meerkeuze' && !category) o.group = weighted(['iedereen', 'jong', 'volwassen', 'oud'], (g) => ({ iedereen: 46, jong: 18, volwassen: 18, oud: 18 }[g]));
      if (k === 'verrassing') { o.category = 'Grappige feiten'; o.group = null; }
      r.q = this.bank.pick(this.memo, o);
    }
    const q = r.q;
    if (q.type === 'waarnietwaar') r.opts = ['Waar', 'Niet waar'];
    else if (q.type === 'volgorde') { do { r.opts = shuffle(q.antwoorden); } while (r.opts.join() === q.antwoorden.join()); }
    else if (q.type === 'meerkeuze') r.opts = shuffle(q.antwoorden);
    r.correct = q.type === 'meerkeuze' || q.type === 'waarnietwaar' ? r.opts.indexOf(q.juist) : null;
    this.setPhase('category', this.fin ? 3.2 : (k === 'normaal' ? 3.8 : 5.5));
  }
  penaltyDue() {
    if (!this.settings.penalties || this.players.size < 2 || this.r.q.type !== 'meerkeuze' || this.r.kind === 'geheugen' || this.r.kind === 'inzet') { this.sincePen++; return false; }
    if (this.fin) return [2, 5, 7].includes(this.fin.no);
    if (this.slotNo < 1) { this.sincePen = 99; return false; }
    if (++this.sincePen >= FREQ[this.settings.penFreq]) { this.sincePen = 0; return true; }
    return false;
  }
  advance() {
    switch (this.phase) {
      case 'intro': return this.nextSlot();
      case 'vote': {
        const c = this.r.cats.map((x, i) => Object.values(this.r.votes).filter((v) => v === i).length), m = Math.max(...c);
        return this.loadQuestion(this.r.cats[pick(c.map((x, i) => (x === m ? i : -1)).filter((x) => x >= 0))]);
      }
      case 'category': if (this.penaltyDue()) { this.makeOffers(); return this.setPhase('penalty', 24); } return this.preQuestion();
      case 'penalty': this.resolvePenalties(); if (!this.r.news.length) return this.preQuestion(); return this.setPhase('penaltyReveal', Math.min(11, 3.5 + this.r.news.length * 1.3));
      case 'penaltyReveal': return this.preQuestion();
      case 'wager': case 'memory': return this.ask();
      case 'question': return this.reveal();
      case 'reveal':
        if (this.fin) { this.climb(); return this.setPhase('tree', this.fin.winner ? 8 : 6); }
        if (this.forceBoard || (this.slotNo + 1 < this.plan.length && (this.slotNo + 1) % (this.plan.length > 20 ? 4 : 3) === 0)) return this.showBoard();
        return this.nextSlot();
      case 'scoreboard': return this.nextSlot();
      case 'finaleIntro': return this.nextFinale();
      case 'tree': if (this.fin.winner || this.fin.no >= FINALE_MAX) return this.endGame(); return this.nextFinale();
      default:
    }
  }
  preQuestion() {
    if (this.r.kind === 'inzet') return this.setPhase('wager', 16);
    if (this.r.kind === 'geheugen') return this.setPhase('memory', 7);
    this.ask();
  }
  ask() {
    const T = this.settings.time, t = this.r.q.type;
    this.setPhase('question', t === 'waarnietwaar' ? Math.min(T, 15) : t === 'volgorde' ? T + 15 : t === 'schatten' ? T + 8 : T);
  }

  // ---- straffen ----
  makeOffers() {
    const order = this.ranked(), n = order.length;
    // wie de vorige keer twee straffen kreeg, mag even bijkomen (alleen als er genoeg andere doelwitten zijn)
    this.r.safe = n >= 4 ? this.list().filter((p) => p.heavy).slice(0, Math.floor(n / 3)).map((p) => p.id) : [];
    order.forEach((p, i) => {
      const low = n > 1 ? i / (n - 1) : 0, cards = shuffle(FX_IDS).slice(0, 4), out = [];
      out.push(cards[0], cards[1]);
      out.push(Math.random() < 0.10 + 0.16 * low ? 'dubbel' : Math.random() < 0.06 + 0.10 * low ? 'karma' : Math.random() < 0.34 ? 'schild' : cards[2]);
      this.r.offers[p.id] = { cards: shuffle(out), extra: shuffle(FX_IDS).slice(0, 4) };
    });
  }
  load(id) { return Object.values(this.r.picks).reduce((s, k) => s + (k.target === id ? k.fx.length : 0), 0); }
  canTarget(from, id, n) { return id !== from && this.players.has(id) && !this.r.safe.includes(id) && this.load(id) + n <= 2; }
  pickPenalty(p, card, fx, target) {
    if (this.phase !== 'penalty') return 'Te laat, de straffen zijn al verdeeld.';
    if (this.done.has(p.id)) return 'Je hebt al gekozen.';
    const of = this.r.offers[p.id];
    if (!of) return 'Je doet vanaf de volgende ronde mee met straffen.';
    if (card === null) { this.r.picks[p.id] = { card: null, fx: [], target: null }; return this.markDone(p); }
    if (!of.cards.includes(card)) return 'Deze kaart heb je niet.';
    if (card === 'schild' || card === 'karma') this.r.picks[p.id] = { card, fx: [], target: null };
    else {
      let list = [card];
      if (card === 'dubbel') { if (!Array.isArray(fx) || fx.length !== 2 || fx[0] === fx[1] || !fx.every((f) => of.extra.includes(f))) return 'Kies twee verschillende straffen.'; list = fx.slice(); }
      if (typeof target !== 'string' || !this.canTarget(p.id, target, list.length)) return 'Deze speler heeft al genoeg op het bord. Kies iemand anders.';
      this.r.picks[p.id] = { card, fx: list, target };
    }
    return this.markDone(p);
  }
  resolvePenalties() {
    const r = this.r, news = [], fx = {}, leader = this.ranked()[0], nameOf = (id) => this.players.get(id).name;
    const give = (id, list) => { fx[id] = fx[id] || []; const add = list.filter((f) => !fx[id].includes(f)).slice(0, 2 - fx[id].length); fx[id].push(...add); return add; };
    const att = {};
    const entries = Object.entries(r.picks).filter(([id, k]) => k.fx.length && this.players.has(id) && this.players.has(k.target));
    const reflected = [];
    for (const [id, k] of entries) {
      const a = this.players.get(id), b = this.players.get(k.target), def = r.picks[b.id] && r.picks[b.id].card;
      a.stats.given += k.fx.length; if (k.card === 'dubbel') a.stats.doubles++;
      att[a.id] = b.id;
      if (def === 'schild') { b.stats.blocked += k.fx.length; news.push({ from: a.id, to: b.id, fx: k.fx, kind: 'schild', text: specialText('schild', a.name, b.name) }); continue; }
      if (def === 'karma') { reflected.push([a, b, k]); continue; }
      give(b.id, k.fx); b.stats.received += k.fx.length;
      const kind = k.card === 'dubbel' ? 'dubbel' : 'raak';
      let text = kind === 'dubbel' ? specialText('dubbel', a.name, b.name) : hitText(k.fx[0], a.name, b.name);
      if (kind === 'raak' && this.prevAttackers[b.id] === a.id && Math.random() < 0.8) text = specialText('wraak', a.name, b.name);
      else if (kind === 'raak' && leader === b && !this.fin && this.qNo > 3 && Math.random() < 0.5) text = specialText('leider', a.name, b.name);
      news.push({ from: a.id, to: b.id, fx: k.fx, kind, text });
    }
    for (const [a, b, k] of reflected) {
      b.stats.karma++; b.stats.blocked += k.fx.length;
      const shield = r.picks[a.id] && r.picks[a.id].card === 'schild';
      if (!shield) { a.stats.received += give(a.id, k.fx).length; }
      news.push({ from: a.id, to: b.id, fx: k.fx, kind: 'karma', text: specialText('karma', a.name, b.name) });
    }
    this.prevAttackers = att;
    this.list().forEach((p) => { p.heavy = (fx[p.id] || []).length >= 2; });
    r.fx = fx; r.news = shuffle(news).sort((x, y) => (x.kind === 'dubbel') - (y.kind === 'dubbel'));
  }

  // ---- invoer ----
  markDone(p) { this.done.add(p.id); this.push(); this.checkAllDone(); return null; }
  checkAllDone() {
    if (!['vote', 'penalty', 'wager', 'question'].includes(this.phase) || this.paused || !this.players.size) return;
    if (this.list().every((p) => this.done.has(p.id) || !this.isOnline(p) || (this.phase === 'penalty' && !this.r.offers[p.id])) && this.done.size) {
      const t = Date.now() + (this.phase === 'question' ? 500 : 900) * this.scale; if (t < this.endsAt) { this.endsAt = t; this.closing = this.phaseNo; }
    }
  }
  vote(p, i) {
    if (this.phase !== 'vote' || this.paused) return 'Stemmen kan nu niet.';
    if (this.done.has(p.id)) return 'Je hebt al gestemd.';
    if (!Number.isInteger(i) || i < 0 || i > 3) return 'Ongeldige keuze.';
    this.r.votes[p.id] = i; return this.markDone(p);
  }
  wager(p, pct) {
    if (this.phase !== 'wager' || this.paused) return 'Inzetten kan nu niet.';
    if (this.done.has(p.id)) return 'Je hebt al ingezet.';
    if (![0, 10, 25, 50].includes(pct)) return 'Ongeldige inzet.';
    this.r.stakes[p.id] = Math.round(p.score * pct / 100 / 10) * 10; return this.markDone(p);
  }
  answer(p, phaseNo, v) {
    if (this.phase !== 'question' || phaseNo !== this.phaseNo) return 'Helaas, de tijd is om.';
    if (this.paused) return 'Het spel staat op pauze.';
    if (this.done.has(p.id)) return 'Je hebt al geantwoord.';
    const t = this.r.q.type;
    if (t === 'schatten') { if (typeof v !== 'number' || !isFinite(v) || Math.abs(v) > 1e15) return 'Vul een getal in.'; }
    else if (t === 'volgorde') { if (!Array.isArray(v) || v.length !== 4 || [...v].sort().join() !== '0,1,2,3') return 'Zet alle vier op volgorde.'; }
    else if (!Number.isInteger(v) || v < 0 || v >= this.r.opts.length) return 'Ongeldig antwoord.';
    this.r.answers.set(p.id, { v, ms: Math.max(0, Date.now() - this.startedAt) });
    return this.markDone(p);
  }

  // ---- uitslag ----
  reveal() {
    const r = this.r, q = r.q, total = this.dur(q.type === 'waarnietwaar' ? Math.min(this.settings.time, 15) : q.type === 'volgorde' ? this.settings.time + 15 : q.type === 'schatten' ? this.settings.time + 8 : this.settings.time);
    const speed = (ms) => Math.round(250 * Math.max(0, Math.min(1, 1 - (ms - 2000 * this.scale) / total)) / 10) * 10;
    const mult = r.kind === 'dubbel' ? 2 : 1, res = {}, before = {};
    this.ranked().forEach((p, i) => { before[p.id] = i; });
    const dist = {};
    if (q.type === 'schatten') {
      const ds = [...new Set(this.list().filter((p) => r.answers.has(p.id)).map((p) => Math.abs(r.answers.get(p.id).v - q.juist)))].sort((a, b) => a - b);
      const n = this.players.size, table = n <= 2 ? [1000, 300] : n === 3 ? [1000, 600, 300] : [1000, 750, 500, 250];
      this.list().forEach((p) => { const a = r.answers.get(p.id); if (a) { const d = Math.abs(a.v - q.juist); dist[p.id] = { d, pts: (table[ds.indexOf(d)] || 100) + (d === 0 ? 250 : 0), ok: ds.indexOf(d) === 0 }; } });
    }
    const quips = [];
    for (const p of this.list()) {
      const a = r.answers.get(p.id); let ok = false, pts = 0, txt = null, part = null;
      if (a) {
        if (q.type === 'schatten') { ok = dist[p.id].ok; pts = dist[p.id].pts; txt = String(a.v); if (dist[p.id].d === 0) p.stats.exact++; }
        else if (q.type === 'volgorde') { part = a.v.filter((x, i) => r.opts[x] === q.antwoorden[i]).length; ok = part === 4; pts = part * 250 + (ok ? speed(a.ms) : 0); txt = `${part} van 4 goed`; }
        else { ok = a.v === r.correct; pts = ok ? 1000 + speed(a.ms) : 0; txt = r.opts[a.v]; }
        p.stats.times.push(a.ms);
      }
      pts *= mult;
      const stake = r.stakes[p.id] || 0; if (r.kind === 'inzet') { p.stats.bet += stake; if (ok) p.stats.betWon += stake; pts += ok ? stake : -stake; }
      p.stats.total++; if (ok) { p.stats.correct++; p.stats.cats[q.categorie] = (p.stats.cats[q.categorie] || 0) + 1; if ((r.fx[p.id] || []).length) p.stats.survived++; }
      const old = p.streak; p.streak = ok ? p.streak + 1 : 0; p.stats.maxStreak = Math.max(p.stats.maxStreak, p.streak);
      if (p.streak === 3) quips.push(`${p.name} heeft er drie op rij goed!`);
      else if (p.streak === 5) quips.push(`${p.name} is niet te stoppen: vijf op rij!`);
      else if (p.streak > 6 && p.streak % 2 === 0) quips.push(`${p.name} heeft stiekem de encyclopedie opgegeten!`);
      if (ok && p.wrong >= 3) quips.push(`${p.name} is terug van weggeweest!`);
      if (!ok && old >= 3) quips.push(`De reeks van ${p.name} is voorbij. Even bijkomen met een oliebol.`);
      p.wrong = ok ? 0 : p.wrong + 1;
      if (!this.fin) p.score = Math.max(0, p.score + pts);
      res[p.id] = { ok, pts: this.fin ? 0 : pts, txt, ms: a ? a.ms : null, part, stake: r.kind === 'inzet' ? stake : null };
    }
    const good = this.list().filter((p) => res[p.id].ok).sort((a, b) => res[a.id].ms - res[b.id].ms);
    if (good[0] && q.type !== 'schatten') { good[0].stats.fastest++; r.fastest = good[0].id; }
    if (this.players.size > 2 && good.length === this.players.size && q.type !== 'schatten') quips.unshift('Iedereen goed! Dat verdient een kerstkransje.');
    if (!good.length && q.type !== 'schatten') quips.unshift(pick(['Niemand goed! Zelfs de kerstboom schaamt zich.', 'Oei, stilte aan tafel. Niemand wist het!', 'Nul goed. Tijd voor een extra bakkie koffie.']));
    if (this.players.size > 3 && good.length === 1 && q.type !== 'schatten') quips.unshift(`Alleen ${good[0].name} wist het!`);
    this.ranked().forEach((p, i) => { p.stats.worstRank = Math.max(p.stats.worstRank, i + 1); if (!this.fin && this.qNo > 3 && before[p.id] - i >= 3) quips.push(`${p.name} stijgt ${before[p.id] - i} plaatsen. Wat een comeback!`); });
    r.res = res; r.quip = quips[0] || null;
    this.setPhase('reveal', this.fin ? 7 : (q.type === 'volgorde' || q.type === 'schatten' ? 11 : 9.5));
  }
  showBoard() {
    this.forceBoard = false;
    const rk = this.ranked(), prev = this.board || {};
    const rows = rk.map((p, i) => ({ id: p.id, score: p.score, prevScore: prev[p.id] ? prev[p.id].score : 0, prevRank: prev[p.id] ? prev[p.id].rank : i + 1 }));
    this.board = {}; rk.forEach((p, i) => { this.board[p.id] = { score: p.score, rank: i + 1 }; });
    this.r.board = rows; this.setPhase('scoreboard', 6 + Math.min(4, rk.length * 0.3));
  }

  // ---- finale ----
  startFinale() {
    this.goFinale = false;
    const rk = this.ranked(), hi = rk.length ? rk[0].score : 0, lo = rk.length ? rk[rk.length - 1].score : 0;
    this.fin = { no: 0, winner: null, started: true };
    rk.forEach((p) => { p.level = hi > lo ? Math.round(3 * (p.score - lo) / (hi - lo)) : 0; });
    this.setPhase('finaleIntro', 12);
  }
  nextFinale() {
    this.fin.no++;
    this.r = { kind: 'finale', answers: new Map(), fx: {}, offers: {}, picks: {}, stakes: {}, votes: {} };
    this.loadQuestion();
  }
  climb() {
    const r = this.r, moves = {}, top = [];
    for (const p of this.list()) {
      const from = p.level, x = r.res[p.id] || {};
      if (x.ok) p.level = Math.min(TOP, p.level + 2 + (r.fastest === p.id ? 1 : 0));
      moves[p.id] = { from, to: p.level };
      if (p.level >= TOP) top.push(p);
    }
    top.sort((a, b) => r.res[a.id].ms - r.res[b.id].ms || b.score - a.score);
    if (top.length) this.fin.winner = top[0].id;
    r.moves = moves;
  }
  endGame() {
    if (this.fin && this.fin.started && !this.fin.no) this.fin = null;
    const rk = this.ranked();
    this.r = { final: rk.map((p) => ({ id: p.id, score: p.score, level: p.level })), awards: makeAwards(rk) };
    this.paused = false; this.setPhase('podium', 0);
  }
  toLobby() {
    this.paused = false; this.fin = null; this.r = {}; this.qNo = 0; this.goFinale = false;
    this.memo.cats = []; this.memo.counts = {};
    this.list().forEach((p) => { p.score = 0; p.level = 0; p.streak = 0; });
    this.setPhase('lobby', 0);
  }

  // ---- bots ----
  planBots() {
    const range = { vote: [2, 8], penalty: [3, 11], wager: [2, 9], question: [3, Math.max(6, this.settings.time * 0.75)] }[this.phase];
    this.botPlan = range ? this.list().filter((p) => p.bot).map((p) => ({ id: p.id, at: this.startedAt + this.dur(rand(range[0], range[1])) })) : [];
    if (this.phase === 'question') this.botPlan.forEach((b) => { b.at += this.dur((this.r.fx[b.id] || []).length * 2); });
  }
  botAct(p) {
    if (this.phase === 'vote') this.vote(p, Math.floor(Math.random() * 4));
    else if (this.phase === 'wager') this.wager(p, pick([0, 10, 25, 25, 50]));
    else if (this.phase === 'penalty') {
      const o = this.r.offers[p.id]; if (!o) return;
      for (const card of shuffle(o.cards)) {
        const n = card === 'dubbel' ? 2 : 1, t = shuffle(this.list().filter((x) => this.canTarget(p.id, x.id, n)));
        if (POWERS[card] && POWERS[card].self) { this.pickPenalty(p, card); return; }
        if (t.length) { this.pickPenalty(p, card, o.extra.slice(0, 2), t[0].id); return; }
      }
      this.pickPenalty(p, null);
    } else if (this.phase === 'question') {
      const q = this.r.q, ok = Math.random() < p.skill; let v;
      if (q.type === 'schatten') v = ok && Math.random() < 0.15 ? q.juist : Math.round(q.eenheid === 'jaartal' ? q.juist + rand(-25, 25) : q.juist * rand(0.5, 1.6));
      else if (q.type === 'volgorde') { v = q.antwoorden.map((a) => this.r.opts.indexOf(a)); if (!ok) v = shuffle(v); }
      else v = ok ? this.r.correct : Math.floor(Math.random() * this.r.opts.length);
      this.answer(p, this.phaseNo, v);
    }
  }

  // ---- hostopdrachten ----
  host(cmd, a) {
    a = a || {};
    const playing = this.phase !== 'lobby' && this.phase !== 'podium';
    switch (cmd) {
      case 'start': return this.start() || null;
      case 'pause': this.pause(false); this.autoPaused = false; return null;
      case 'resume': this.resume(); return null;
      case 'next': if (!playing) return 'Er loopt nu geen spel.'; this.resume(); if (this.phase === 'question') this.endsAt = Math.min(this.endsAt, Date.now()); else this.advance(); return null;
      case 'skip': if (!playing) return 'Er loopt nu geen spel.'; this.resume();
        if (!['vote', 'category', 'penalty', 'penaltyReveal', 'wager', 'memory', 'question'].includes(this.phase)) this.advance();
        else if (this.fin) { this.fin.no--; this.nextFinale(); } else this.nextSlot(); return null;
      case 'board': if (!playing || this.fin) return 'De tussenstand kan nu niet getoond worden.'; if (this.phase === 'reveal') this.showBoard(); else this.forceBoard = true; this.push(); return null;
      case 'finale': if (!playing || this.fin) return 'De finale kan nu niet gestart worden.'; this.resume(); this.goFinale = true; if (this.phase !== 'question') this.nextSlot(); else this.push(); return null;
      case 'end': if (!playing) return 'Er loopt nu geen spel.'; this.endGame(); return null;
      case 'again': this.toLobby(); return null;
      case 'bots': { if (this.phase !== 'lobby') return 'Bots toevoegen kan alleen in de lobby.'; const n = Math.max(1, Math.min(8, parseInt(a.n, 10) || 1)); if (this.players.size >= MAX_PLAYERS) return 'Het spel zit vol.'; this.addBots(n); return null; }
      case 'nobots': this.list().filter((p) => p.bot).forEach((p) => this.removePlayer(p.id)); return null;
      case 'kick': this.removePlayer(String(a.id)); return null;
      case 'relink': { const p = this.players.get(String(a.id)); if (!p || p.bot) return 'Speler niet gevonden.'; p.relinkUntil = Date.now() + 180000; this.push(); return null; }
      case 'settings': return this.applySettings(a);
      default: return 'Onbekende opdracht.';
    }
  }
  applySettings(a) {
    const s = this.settings, lob = this.phase === 'lobby';
    const one = (k, ok, live) => { if (a[k] !== undefined && ok(a[k]) && (lob || live)) s[k] = a[k]; };
    const bool = (v) => typeof v === 'boolean';
    one('length', (v) => Object.prototype.hasOwnProperty.call(LENGTHS, v)); one('time', (v) => [15, 20, 25, 30].includes(v), true);
    one('difficulty', (v) => ['makkelijk', 'gemengd', 'moeilijk'].includes(v), true);
    one('penalties', bool, true); one('penFreq', (v) => Object.prototype.hasOwnProperty.call(FREQ, v), true); one('sound', bool, true); one('music', bool, true); one('auto', bool, true); one('finale', bool, true);
    one('specials', bool); one('fast', bool);
    if (Array.isArray(a.excluded)) { const all = this.bank.categories(), ex = all.filter((c) => a.excluded.includes(c)); if (all.length - ex.length < 5) return 'Laat minstens vijf categorieën aan staan.'; s.excluded = ex; }
    this.push(); return null;
  }

  // ---- verbindingen en weergave ----
  attach(sock, role, player, isHost) {
    this.detach(sock, true);
    sock.data.game = this; sock.data.role = role; sock.data.pid = player ? player.id : null; sock.data.isHost = !!isHost;
    this.sockets.add(sock); if (player) player.conns.add(sock);
    this.lastSeen = Date.now(); sock.emit('state', this.view(sock)); this.push();
  }
  detach(sock, quiet) {
    const g = sock.data.game; if (!g) return;
    g.sockets.delete(sock); const p = g.players.get(sock.data.pid); if (p) p.conns.delete(sock);
    sock.data.game = null; g.lastSeen = Date.now(); if (!quiet) { g.checkAllDone(); g.push(); }
  }
  push() { if (this.bt) return; this.bt = setTimeout(() => { this.bt = null; for (const s of this.sockets) s.emit('state', this.view(s)); }, 25); }
  estimate() { const n = LENGTHS[this.settings.length], s = this.settings; return Math.round((n * (26 + s.time * 0.55 + (s.penalties ? 24 / FREQ[s.penFreq] : 0)) + (s.finale ? 330 : 0)) / 60); }
  view(sock) {
    const { role, pid, isHost } = sock.data, rk = this.ranked(), rank = {}; rk.forEach((p, i) => { rank[p.id] = i + 1; });
    const me = this.players.get(pid), r = this.r;
    const v = {
      code: this.code, phase: this.phase, no: this.phaseNo, now: Date.now(), startedAt: this.startedAt, endsAt: this.endsAt, paused: this.paused, pausedAt: this.paused ? this.pausedAt : 0, waiting: !!this.waiting,
      qNo: this.qNo, qTotal: this.qTotal, kind: r.kind || null, fin: this.fin ? { no: this.fin.no, max: FINALE_MAX, top: TOP, winner: this.fin.winner } : null,
      sound: this.settings.sound, music: this.settings.music, compactFast: this.settings.fast, hostOnline: this.hostOnline(), hasHost: this.hostTokens.size > 0, tv: this.tvOnline(),
      players: this.list().map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, bot: p.bot, online: this.isOnline(p), score: p.score, level: p.level, streak: p.streak, rank: rank[p.id], done: !!(this.done && this.done.has(p.id)) })),
      me: me ? me.id : null, d: this.data(role, me)
    };
    if (role === 'tv' && sock.data.tvOwner) v.pair = this.pairToken;
    if (isHost) v.host = { settings: this.settings, estimate: this.estimate(), categories: this.bank.categories(), relink: this.list().filter((p) => p.relinkUntil > Date.now()).map((p) => p.id), pair: sock.data.showPair ? this.pairToken : null, goFinale: this.goFinale };
    return v;
  }
  data(role, me) {
    const r = this.r, q = r.q, id = me && me.id;
    switch (this.phase) {
      case 'vote': return { cats: r.cats, mine: id && r.votes[id] !== undefined ? r.votes[id] : null };
      case 'category': return { cat: q.onderwerp || q.categorie, type: q.type };
      case 'penalty': {
        const full = this.list().filter((p) => r.safe.includes(p.id) || this.load(p.id) >= 2).map((p) => p.id);
        const o = { cat: q.categorie, full, half: this.list().filter((p) => this.load(p.id) === 1).map((p) => p.id), safe: r.safe };
        if (id && r.offers[id]) { o.offer = r.offers[id]; o.pick = r.picks[id] || null; } return o;
      }
      case 'penaltyReveal': return { news: r.news, fx: id ? r.fx[id] || [] : null, shield: id && r.picks[id] ? r.picks[id].card : null };
      case 'wager': return { cat: q.categorie, score: me ? me.score : 0, mine: id && r.stakes[id] !== undefined ? r.stakes[id] : null };
      case 'memory': return { seq: q.reeks };
      case 'question': {
        const o = { cat: q.onderwerp || q.categorie, type: q.type, q: q.vraag, opts: q.type === 'schatten' ? null : r.opts, unit: q.eenheid || '', year: q.eenheid === 'jaartal' };
        if (role === 'tv') { o.fxAll = r.fx; } else if (id) { o.fx = r.fx[id] || []; const a = r.answers.get(id); o.mine = a ? a.v : null; }
        return o;
      }
      case 'reveal': return { cat: q.onderwerp || q.categorie, type: q.type, q: q.vraag, opts: r.opts || null, correct: r.correct, answer: q.type === 'volgorde' ? q.antwoorden : q.type === 'schatten' ? q.juist : q.juist, unit: q.eenheid || '', year: q.eenheid === 'jaartal', fact: q.weetje, res: r.res, quip: r.quip, fastest: r.fastest || null, picks: r.opts && q.type !== 'volgorde' ? [...r.answers].map(([p, a]) => [p, a.v]) : [] };
      case 'scoreboard': return { rows: r.board };
      case 'tree': return { moves: r.moves, fastest: r.fastest || null };
      case 'podium': return { final: r.final, awards: r.awards };
      default: return {};
    }
  }
}
function cleanName(n) {
  if (typeof n !== 'string') return '';
  n = n.normalize('NFC').replace(/[\u0000-\u001f\u007f<>&"'`\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, '').replace(/\s+/g, ' ').trim();
  return n && [...n].length <= 14 ? n : '';
}
module.exports = { Game, AVATARS, MAX_PLAYERS, TOP, cleanName, sameToken };
