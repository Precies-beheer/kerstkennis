'use strict';
/* Speelt een heel spel zonder tv met drie echte telefoonschermen en bots. Gebruik: node test/zondertv.js (vereist Playwright) */
const path = require('path'), fs = require('fs'), { chromium } = require('playwright'), { createApp } = require('../src/server');
const OUT = path.join(__dirname, '..', 'shots'), wait = (ms) => new Promise((r) => setTimeout(r, ms)); fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const a = createApp({ scale: 0.2 }); await new Promise((r) => a.server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${a.server.address().port}`, b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [], seen = {};
  const page = async (n, w, h) => { const p = await (await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true })).newPage(); p.on('pageerror', (e) => errs.push(n + ': ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(n + ': ' + m.text()); }); return p; };
  const join = async (p, name, i) => { await p.fill('#nm', name); await p.tap(`.avgrid button:not([disabled]) >> nth=${i}`); await p.tap('[data-a=mee]'); await p.waitForSelector('#top .who'); };
  const host = await page('host', 390, 664); await host.goto(url + '/'); await host.tap('text=Nieuw spel zonder tv'); await host.tap('[data-a=maak]'); await host.waitForSelector('#nm'); await join(host, 'Joep', 0); await host.waitForSelector('.qrbox svg');
  const g = [...a.games.values()][0], wa = await host.getAttribute('a.btn.green', 'href'); if (!decodeURIComponent(wa).includes(`${url}/play?code=${g.code}`)) errs.push('uitnodiging klopt niet: ' + wa);
  const oma = await page('oma', 320, 520), sam = await page('sam', 375, 553); await oma.goto(`${url}/play?code=${g.code}`); await join(oma, 'Oma Truus', 3); await sam.goto(url + '/play'); await sam.fill('#cd', g.code); await sam.tap('[data-a=code]'); await sam.waitForSelector('#nm'); await join(sam, 'Sam', 5);
  await host.tap('#app [data-a=snd]'); await wait(300); if (!await host.evaluate(() => window.SFX.on)) errs.push('geluid host gaat niet aan');
  const shot = (p, n) => p.screenshot({ path: path.join(OUT, 'zondertv-' + n + '.jpg'), type: 'jpeg', quality: 75 });
  await shot(host, 'lobby'); g.addBots(5); g.applySettings({ length: 'kort', penFreq: 'veel' });
  const mp = g.makePlan.bind(g); g.makePlan = () => { mp(); return ['normaal', 'normaal', 'stemmen', 'dubbel', 'waarnietwaar', 'schatten', 'inzet', 'volgorde', 'geheugen', 'verrassing']; };
  const tap = (p, s, k) => p.evaluate(([q, n]) => { const e = document.querySelectorAll(q)[n]; if (e) e.click(); }, [s, k || 0]);
  await tap(host, '[data-a=start]'); let last = -1, n = 0; const t0 = Date.now();
  while (g.phase !== 'podium' && Date.now() - t0 < 180000) {
    if (g.phaseNo === last) { await wait(25); continue; } last = g.phaseNo; const ph = g.phase, k = ph + '-' + (g.fin ? 'finale' : g.r.kind || ''); await wait(200);
    for (const p of [host, oma, sam]) {
      const t = await p.evaluate(() => document.getElementById('app').innerText + (document.getElementById('app').scrollWidth > document.getElementById('app').clientWidth ? ' BREED' : '')); if (/televisie|\btv\b/i.test(t)) errs.push(k + ' verwijst naar de tv'); if (/BREED|undefined|NaN/.test(t)) errs.push(k + ' weergavefout'); if (g.phaseNo === last && t.trim().length < 5) errs.push(k + ' leeg scherm');
      if (ph === 'vote') await tap(p, '[data-a=vote]', 1); if (ph === 'wager') await tap(p, '[data-a=wager]', 2);
      if (ph === 'penalty') { await tap(p, '.pw', 0); await wait(40); await tap(p, '[data-a=two]', 0); await wait(30); await tap(p, '[data-a=two]', 1); await wait(40); await tap(p, '[data-a=target]:not([disabled])', 0); }
      if (ph === 'question') { const q = g.r.q.type; if (q === 'schatten') { await tap(p, '[data-v="7"]'); await tap(p, '[data-v=OK]'); } else if (q === 'volgorde') { for (const i of [2, 0, 1]) await tap(p, '[data-a=ord]', i); await tap(p, '[data-a=ordok]'); } else await tap(p, '[data-a=ans]', p === sam ? 1 : g.r.correct); }
      if (ph === 'reveal') await tap(p, '[data-a=react]', 1);
    }
    if (!seen[k] || (g.fin && g.fin.winner)) { seen[k] = 1; n++; if (g.phaseNo === last) { await shot(oma, String(n).padStart(2, '0') + '-' + k); } }
  }
  if (g.phase !== 'podium') errs.push('einde niet gehaald'); await wait(400); await shot(host, 'podium');
  if ((await host.locator('text=De prijzen').count()) !== 1) errs.push('geen prijzen');
  // een tv die later aansluit neemt het over, en als die weggaat schakelen de telefoons terug
  const tv = await b.newPage(); await tv.goto(`${url}/tv?code=${g.code}`); await wait(600); if (await host.locator('text=De prijzen').count()) errs.push('schakelt niet om naar tv'); await tv.close(); await wait(600); if (!await host.locator('text=De prijzen').count()) errs.push('schakelt niet terug');
  await tap(host, '[data-a=again]'); await wait(500); if (!await host.locator('.qrbox svg').count()) errs.push('geen QR na opnieuw');
  console.log('fasen gezien:', Object.keys(seen).join(' '), Math.round((Date.now() - t0) / 1000) + 's');
  await b.close(); await a.close(); console.log(errs.length ? 'FOUTEN:\n' + [...new Set(errs)].join('\n') : 'zonder tv: geen fouten'); process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
