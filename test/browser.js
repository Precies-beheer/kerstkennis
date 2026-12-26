'use strict';
/* Browsertest met echte schermen. Vereist Playwright. Gebruik: node test/browser.js rondes|finale|straffen|formaten
   Schermafbeeldingen komen in shots/. */
const path = require('path'), fs = require('fs'), { chromium } = require('playwright');
const { createApp } = require('../src/server'), { FX_IDS } = require('../src/penalties');
const mode = process.argv[2] || 'rondes', OUT = path.join(__dirname, '..', 'shots'), wait = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const a = createApp({ scale: mode === 'rondes' ? 0.2 : mode === 'finale' ? 0.2 : 1 }); await new Promise((r) => a.server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${a.server.address().port}`, b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const watch = (p, n) => { p.on('pageerror', (e) => errs.push(n + ': ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(n + ' console: ' + m.text()); }); return p; };
  const shot = (p, n) => p.screenshot({ path: path.join(OUT, `${mode}-${n}.jpg`), type: 'jpeg', quality: 70 });
  const tvs = async (w, h, q) => { const p = watch(await (await b.newContext({ viewport: { width: w, height: h } })).newPage(), 'tv' + w); await p.goto(url + '/tv' + q); return p; };
  const tv = await tvs(1920, 1080, '?compat=0'); await tv.waitForSelector('#new'); await tv.click('#new'); await tv.waitForSelector('.qr.host svg');
  const g = [...a.games.values()][0];
  const phone = async (u, name, i, w, h) => { const p = watch(await (await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true })).newPage(), name); await p.goto(u); await p.fill('#nm', name); await p.tap(`.avgrid button:not([disabled]) >> nth=${i}`); await p.tap('[data-a=mee]'); await p.waitForSelector('#top .who'); return p; };
  const host = await phone(`${url}/host?code=${g.code}&k=${g.pairToken}`, 'Joep', 0, 390, 664), play = `${url}/play?code=${g.code}`, oma = await phone(play, 'Oma Truus', 4, 320, 520);
  const tap = (p, sel, k) => p.evaluate(([s, n]) => { const e = document.querySelectorAll(s)[n]; if (e) e.click(); }, [sel, k || 0]);
  const fit = async (key) => { const o = await tv.evaluate(() => { const s = document.querySelector('.strip'), f = document.getElementById('foot').getBoundingClientRect(); let y = 0; document.querySelectorAll('#main .fact,#main .opts,#main .ord,#main .guess,#main .q,#main .news,#main .plist,#main .br,#main .awr,#main .codebox').forEach((e) => { y = Math.max(y, e.getBoundingClientRect().bottom); }); return Math.round(y - (s ? s.getBoundingClientRect().top : f.top)); }); if (o > 4) errs.push(`tv overlap ${o}px bij ${key}: ${g.r.q ? g.r.q.vraag : ''}`); };

  if (mode === 'rondes' || mode === 'finale') {
    g.addBots(mode === 'finale' ? 14 : 5); g.applySettings({ length: 'kort', penFreq: 'veel' }); await wait(500); await shot(tv, '00-lobby'); await fit('lobby');
    const mp = g.makePlan.bind(g); g.makePlan = () => { mp(); return mode === 'finale' ? ['normaal'] : ['normaal', 'stemmen', 'dubbel', 'waarnietwaar', 'schatten', 'inzet', 'volgorde', 'geheugen', 'verrassing']; }; if (mode === 'rondes') g.settings.finale = false;
    await tap(host, '[data-a=start]'); let last = -1, n = 10; const t0 = Date.now(), seen = {};
    while (g.phase !== 'podium' && Date.now() - t0 < 100000) {
      if (g.phaseNo === last) { await wait(30); continue; } last = g.phaseNo; const ph = g.phase, key = ph + '-' + (g.fin ? 'finale' : g.r.kind || ''); n++;
      if (ph === 'reveal' || ph === 'tree' || !seen[key]) { await wait(ph === 'scoreboard' ? 1500 : 1000); if (g.phaseNo === last) { await fit(key); if (!seen[key] || (g.fin && g.fin.winner)) { await Promise.all([shot(tv, n + '-' + key), shot(oma, n + '-' + key + '-tel')]); seen[key] = 1; } } }
      for (const p of [host, oma]) {
        if (ph === 'vote') await tap(p, '[data-a=vote]', 1); if (ph === 'wager') await tap(p, '[data-a=wager]', 2);
        if (ph === 'penalty') { await tap(p, '.pw', 0); await wait(50); await tap(p, '[data-a=two]', 0); await wait(30); await tap(p, '[data-a=two]', 1); await wait(50); await tap(p, '[data-a=target]:not([disabled])', 0); }
        if (ph === 'question') { await wait(150); const t = g.r.q.type; if (t === 'schatten') { await tap(p, '[data-v="7"]'); await tap(p, '[data-v="5"]'); await tap(p, '[data-v=OK]'); } else if (t === 'volgorde') { for (const i of [2, 0, 1]) await tap(p, '[data-a=ord]', i); await tap(p, '[data-a=ordok]'); } else await tap(p, '[data-a=ans]', p === host ? g.r.correct : 1); await wait(80); const id = g.list().find((x) => x.name === (p === host ? 'Joep' : 'Oma Truus')).id; if (!g.r.answers.has(id)) console.log('geen antwoord', p === host ? 'host' : 'oma', key, 'fase nu', g.phase, 'na', Date.now() - g.startedAt, 'ms', JSON.stringify(g.r.fx[id] || [])); }
      }
    }
    console.log(mode, 'eindfase', g.phase, Math.round((Date.now() - t0) / 1000) + 's', g.fin ? 'finalevragen ' + g.fin.no : ''); if (g.phase !== 'podium') errs.push('einde niet gehaald');
    await wait(9800); await fit('podium'); await shot(tv, '90-podium'); await shot(host, '90-einde-tel');
    console.log(g.list().filter((p) => !p.bot).map((p) => `${p.name}: ${p.stats.times.length}/${p.stats.total} beantwoord`).join(', '));
  }
  if (mode === 'straffen') {
    const kid = await phone(play, 'Sam', 6, 375, 553), sets = FX_IDS.map((f) => [f]).concat([['ijs', 'cadeau'], ['donker', 'bom'], ['inkt', 'warboel'], ['dans', 'cadeau'], ['monster', 'omgekeerd']]); clearInterval(g.timer);
    for (const s of sets) {
      const q = { id: 'x', type: 'meerkeuze', categorie: 'Test', vraag: 'Welke voetballer droeg vaak nummer 14?', antwoorden: ['Johan Cruijff', 'Marco van Basten', 'Ruud Gullit', 'Dennis Bergkamp'], juist: 'Johan Cruijff', weetje: '-' };
      const id = g.list().find((p) => p.name === 'Sam').id; g.r = { kind: 'normaal', q, opts: q.antwoorden, correct: 0, answers: new Map(), fx: { [id]: s }, offers: {}, picks: {}, stakes: {}, votes: {} }; g.ask(); await wait(450); await shot(kid, s.join('+'));
      const t0 = Date.now(); let taps = 0; const lagen = () => kid.evaluate(() => { const e = document.querySelector('.stun,.ice,.bulb,.gift,.blob:not(.bomb)'); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.min(innerWidth - 3, Math.max(3, r.left + r.width / 2)), r.top + r.height / 2]; });
      let l; while ((l = await lagen()) && Date.now() - t0 < 9000) { taps++; await kid.touchscreen.tap(l[0], l[1]); await wait(35); }
      const cleared = Date.now() - t0; if (g.r.answers.size) errs.push(s + ': tikken op een obstakel gaf per ongeluk antwoord'); await wait(260);
      if (s.includes('bom')) { const bb = await kid.locator('.bomb').first().boundingBox(); await kid.touchscreen.tap(bb.x + 29, bb.y + 29); await wait(100); await shot(kid, 'boem'); const an = await kid.locator('.ans').nth(1).boundingBox(); await kid.touchscreen.tap(an.x + an.width / 2, an.y + 10); await wait(100); if (g.r.answers.size) errs.push('bom: antwoord tijdens de klap'); await wait(1800); }
      for (let i = 0; i < 6 && !g.r.answers.size; i++) { const x = await kid.evaluate((i) => { const r = document.querySelectorAll('.ans')[i % 4].getBoundingClientRect(); return [r.left + r.width * 0.3, r.top + r.height / 2]; }, i); await kid.touchscreen.tap(x[0], x[1]); await wait(250); }
      console.log(s.join('+').padEnd(20), 'tikken', String(taps).padStart(2), 'vrij na', cleared + 'ms', g.r.answers.size ? 'antwoord lukt' : 'GEEN ANTWOORD'); if (!g.r.answers.size) errs.push(s + ': geen antwoord mogelijk');
    }
    // vanzelf weg na acht seconden
    g.r.fx = { [g.list().find((p) => p.name === 'Sam').id]: ['ijs', 'donker'] }; g.r.answers.clear(); g.ask(); await wait(8600); if (await kid.locator('.lay').count()) errs.push('straf verdwijnt niet vanzelf');
  }
  if (mode === 'formaten') {
    g.addBots(9); g.applySettings({ time: 30 }); const extra = [await tvs(1280, 720, `?code=${g.code}&compat=0`), await tvs(3840, 2160, `?code=${g.code}&compat=0`), await tvs(1280, 720, `?code=${g.code}&compat=1`), await tvs(1024, 768, `?code=${g.code}&compat=0`)], nm = ['720', '4k', 'compat', '4x3'];
    clearInterval(g.timer); const all = async (k) => { await wait(1500); await Promise.all(extra.map((p, i) => shot(p, k + '-' + nm[i]))); for (const p of extra) if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight)) errs.push('scrollt: ' + k); };
    await all('lobby'); await tap(host, '[data-a=start]'); await wait(200); g.nextSlot(); g.ask(); await all('vraag'); g.reveal(); await all('uitslag'); g.showBoard(); await wait(1300); await all('stand'); g.startFinale(); await wait(1500); await all('finale'); g.endGame(); await wait(9000); await all('podium');
    for (const u of ['/', '/diagnose', '/host', '/play']) { const p = watch(await b.newPage({ viewport: { width: 390, height: 700 } }), u); await p.goto(url + u); await wait(2500); await shot(p, 'pagina' + u.replace('/', '-')); }
  }
  await b.close(); await a.close(); console.log(errs.length ? 'FOUTEN:\n' + [...new Set(errs)].join('\n') : mode + ': geen fouten'); process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
