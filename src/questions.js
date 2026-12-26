'use strict';
const fs = require('fs');
const path = require('path');
const { shuffle, weighted, pick } = require('./util');

const DIR = path.join(__dirname, '..', 'data', 'vragen');
const LEVELS = ['makkelijk', 'gemiddeld', 'moeilijk'];
const GROUPS = ['iedereen', 'jong', 'volwassen', 'oud'];
const TYPES = ['meerkeuze', 'waarnietwaar', 'schatten', 'volgorde'];
const MIX = {
  makkelijk: { makkelijk: 55, gemiddeld: 42, moeilijk: 3 },
  gemengd: { makkelijk: 30, gemiddeld: 50, moeilijk: 20 },
  moeilijk: { makkelijk: 8, gemiddeld: 47, moeilijk: 45 }
};

function load(dir = DIR) {
  const all = [];
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
    let list;
    try { list = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); }
    catch (e) { throw new Error(`${f} is geen geldige JSON: ${e.message}`); }
    list.forEach((q) => all.push(Object.assign({ bestand: f }, q)));
  }
  return all;
}

function validate(list) {
  const err = [], ids = new Set(), texts = new Map();
  for (const q of list) {
    const w = `${q.bestand || '?'} / ${q.id || '(geen id)'}`;
    const bad = (m) => err.push(`${w}: ${m}`);
    if (!q.id || typeof q.id !== 'string') bad('id ontbreekt');
    if (ids.has(q.id)) bad('dubbel id'); ids.add(q.id);
    if (!q.categorie) bad('categorie ontbreekt');
    if (!LEVELS.includes(q.moeilijkheid)) bad('ongeldige moeilijkheid');
    if (!TYPES.includes(q.type)) bad('ongeldig type');
    if (!GROUPS.includes(q.doelgroep)) bad('ongeldige doelgroep');
    if (!q.vraag || q.vraag.length > 150) bad('vraag ontbreekt of is langer dan 150 tekens');
    if (!q.weetje || q.weetje.length > 220) bad('weetje ontbreekt of is langer dan 220 tekens');
    const t = String(q.vraag).toLowerCase().replace(/[^a-z0-9à-ÿ]/g, '');
    if (texts.has(t)) bad(`zelfde vraag als ${texts.get(t)}`); texts.set(t, q.id);
    const a = q.antwoorden;
    if (q.type === 'schatten') {
      if (typeof q.juist !== 'number' || !isFinite(q.juist)) bad('juist moet een getal zijn');
      continue;
    }
    if (!Array.isArray(a)) { bad('antwoorden ontbreken'); continue; }
    if (a.some((x) => typeof x !== 'string' || !x.trim() || x.length > 48)) bad('leeg of te lang antwoord (max 48)');
    if (new Set(a.map((x) => String(x).toLowerCase().trim())).size !== a.length) bad('dubbele antwoorden');
    if (q.type === 'waarnietwaar') { if (a.join('|') !== 'Waar|Niet waar') bad('antwoorden moeten Waar en Niet waar zijn'); }
    else if (a.length !== 4) bad('er moeten 4 antwoorden zijn');
    if (q.type !== 'volgorde' && !a.includes(q.juist)) bad('juist staat niet tussen de antwoorden');
  }
  return err;
}

class Bank {
  constructor(list) { this.list = list; this.usage = new Map(); }
  categories() { return [...new Set(this.list.map((q) => q.categorie))].sort((a, b) => a.localeCompare(b, 'nl')); }
  // memo: { used:Set, cats:[laatst gebruikte], counts:{} }
  pick(memo, o) {
    const ex = new Set(o.excluded || []);
    const base = this.list.filter((q) => q.type === o.type);
    let pool = base.filter((q) => !memo.used.has(q.id) && !ex.has(q.categorie));
    if (o.category) { const c = pool.filter((q) => q.categorie === o.category); if (c.length) pool = c; }
    if (!pool.length) pool = base.filter((q) => !memo.used.has(q.id));
    if (!pool.length) { base.forEach((q) => memo.used.delete(q.id)); pool = base; }
    if (o.group) { const c = pool.filter((q) => q.doelgroep === o.group); if (c.length) pool = c; }
    const mix = MIX[o.difficulty] || MIX.gemengd;
    const lvl = weighted(LEVELS, (l) => mix[l]);
    const l1 = pool.filter((q) => q.moeilijkheid === lvl); if (l1.length) pool = l1;
    if (!o.category) {
      const recent = memo.cats.slice(-4);
      const c = pool.filter((q) => !recent.includes(q.categorie)); if (c.length) pool = c;
      // eerst een categorie kiezen, zodat grote categorieën niet overheersen
      const cats = [...new Set(pool.map((q) => q.categorie))];
      const cat = weighted(cats, (x) => 1 / (1 + 4 * (memo.counts[x] || 0)));
      pool = pool.filter((q) => q.categorie === cat);
    }
    const q = weighted(pool, (x) => 1 / (1 + 5 * (this.usage.get(x.id) || 0)));
    memo.used.add(q.id); memo.cats.push(q.categorie); memo.counts[q.categorie] = (memo.counts[q.categorie] || 0) + 1;
    this.usage.set(q.id, (this.usage.get(q.id) || 0) + 1);
    return q;
  }
  voteCats(memo, excluded) {
    const ex = new Set(excluded || []);
    const cats = this.categories().filter((c) => !ex.has(c) && this.list.some((q) => q.type === 'meerkeuze' && q.categorie === c && !memo.used.has(q.id)));
    const fresh = cats.filter((c) => !memo.cats.slice(-4).includes(c));
    return shuffle(fresh.length >= 4 ? fresh : cats).slice(0, 4);
  }
}

// ---- Het geheugenmonster: rondes worden ter plekke bedacht ----
const ITEMS = [['🎅', 'Kerstman'], ['🎄', 'Kerstboom'], ['🎁', 'Cadeau'], ['⛄', 'Sneeuwpop'], ['🔔', 'Bel'], ['⭐', 'Ster'], ['🍪', 'Koekje'], ['🍎', 'Appel'],
  ['🚗', 'Auto'], ['🚲', 'Fiets'], ['🐧', 'Pinguïn'], ['🐱', 'Kat'], ['🐶', 'Hond'], ['🐵', 'Aap'], ['🎸', 'Gitaar'], ['⚽', 'Voetbal'], ['👑', 'Kroon'], ['🔑', 'Sleutel'],
  ['🍌', 'Banaan'], ['🍕', 'Pizza'], ['🍓', 'Aardbei'], ['🐸', 'Kikker'], ['🌙', 'Maan'], ['🎩', 'Hoge hoed'], ['🚀', 'Raket'], ['🐷', 'Varken']];
function memoryRound() {
  const s = shuffle(ITEMS), n = 7, shown = s.slice(0, n), rest = s.slice(n), kind = pick(['niet', 'eerst', 'na', 'aantal']);
  let vraag, juist, fout, seq = shown.map((x) => x[0]);
  if (kind === 'niet') { vraag = 'Welke stond er NIET bij?'; juist = rest[0][1]; fout = shuffle(shown).slice(0, 3).map((x) => x[1]); }
  else if (kind === 'eerst') { const last = Math.random() < 0.5; const c = shown[last ? n - 1 : 0]; vraag = last ? 'Welke stond helemaal achteraan?' : 'Welke stond helemaal vooraan?'; juist = c[1]; fout = shuffle(shown.filter((x) => x !== c)).slice(0, 3).map((x) => x[1]); }
  else if (kind === 'na') { const i = 1 + Math.floor(Math.random() * (n - 3)); vraag = `Wat stond direct rechts van: ${shown[i][1]}?`; juist = shown[i + 1][1]; fout = shuffle(shown.filter((x, k) => k !== i && k !== i + 1)).slice(0, 3).map((x) => x[1]); }
  else {
    const c = 2 + Math.floor(Math.random() * 3), it = shown[0];
    seq = shuffle([].concat(Array(c).fill(it[0]), shown.slice(1, 9 - c).map((x) => x[0])));
    vraag = `Hoe vaak zag je dit: ${it[1]}?`; juist = `${c} keer`; fout = [1, 2, 3, 4, 5].filter((x) => x !== c).slice(0, 3).map((x) => `${x} keer`);
  }
  return { id: 'geheugen', categorie: 'Het geheugenmonster', moeilijkheid: 'gemiddeld', type: 'meerkeuze', doelgroep: 'iedereen', vraag, antwoorden: [juist, ...fout], juist, weetje: 'Dit was de reeks: ' + seq.join(' '), reeks: seq };
}
module.exports = { load, validate, Bank, memoryRound, LEVELS, GROUPS, TYPES };
