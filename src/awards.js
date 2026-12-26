'use strict';
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const sec = (ms) => (ms / 1000).toFixed(1).replace('.', ',');
// Iedere speler krijgt precies één onderscheiding, gebaseerd op wat er echt gebeurd is.
function makeAwards(rk) {
  const n = rk.length, out = [], left = new Set(rk.map((p) => p.id));
  if (!n) return out;
  const give = (p, icon, title, why) => { if (p && left.has(p.id)) { left.delete(p.id); out.push({ id: p.id, icon, title, why }); } };
  const top = (f, min) => { const c = rk.filter((p) => left.has(p.id) && f(p) >= min).sort((a, b) => f(b) - f(a)); return c[0]; };
  let p;
  give(rk[0], '👑', 'De kerstkampioen', 'Wint KerstKennis en mag het laatste oliebolletje!');
  p = top((x) => x.stats.given, 2); if (p) give(p, '😈', 'De grootste saboteur', `Deelde ${p.stats.given} straffen uit`);
  p = top((x) => x.stats.received, 2); if (p) give(p, '🎯', 'Het favoriete doelwit', `Ving ${p.stats.received} straffen op en bleef lachen`);
  p = top((x) => x.stats.correct, 1); if (p) give(p, '🎓', 'De grootste slimmerik', `${p.stats.correct} vragen goed`);
  p = top((x) => x.stats.fastest, 2); if (p) give(p, '⚡', 'De snelste denker', `${p.stats.fastest} keer als eerste goed`);
  p = top((x) => x.stats.worstRank - (rk.indexOf(x) + 1), 2); if (p) give(p, '🚀', 'De verrassende comeback', `Van plek ${p.stats.worstRank} naar plek ${rk.indexOf(p) + 1}`);
  p = top((x) => x.stats.blocked, 1); if (p) give(p, '👼', 'De beschermengel', `Weerde ${p.stats.blocked} straf${p.stats.blocked > 1 ? 'fen' : ''} af`);
  p = top((x) => x.stats.bet, 300); if (p) give(p, '🎲', 'De grootste gokker', `Zette ${p.stats.bet} punten op het spel`);
  p = top((x) => x.stats.survived, 2); if (p) give(p, '💪', 'De onverstoorbare', `${p.stats.survived} keer goed ondanks een straf`);
  p = top((x) => x.stats.exact, 1); if (p) give(p, '🔮', 'De helderziende', 'Raadde een getal precies goed');
  p = top((x) => x.stats.maxStreak, 3); if (p) give(p, '🔥', 'De stoomtrein', `${p.stats.maxStreak} goede antwoorden op rij`);
  p = top((x) => avg(x.stats.times), 1); if (p && left.size > 1) give(p, '🐌', 'De zorgvuldige denker', `Nam gemiddeld ${sec(avg(p.stats.times))} seconden de tijd`);
  for (const x of rk) if (left.has(x.id)) {
    const c = Object.entries(x.stats.cats).sort((a, b) => b[1] - a[1])[0];
    if (c) give(x, '🌟', `Kenner van ${c[0]}`, `${c[1]} keer goed in deze categorie`); else give(x, '💖', 'De gezelligste deelnemer', 'Deed tot het einde vrolijk mee');
  }
  return out;
}
module.exports = { makeAwards };
