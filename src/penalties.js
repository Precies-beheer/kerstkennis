'use strict';
// Straffen en power-ups. 'icon' gebruikt bewust oudere emoji's, zodat ook oudere tv's ze kunnen tonen.
const FX = {
  ijs:      { name: 'Bevriezing', icon: '❄️', desc: 'Antwoorden onder een laag ijs' },
  storm:    { name: 'Sneeuwstorm', icon: '🌨️', desc: 'Sneeuw over de antwoorden' },
  cadeau:   { name: 'Cadeautjeschaos', icon: '🎁', desc: 'Eerst alles uitpakken' },
  inkt:     { name: 'Inktvlekken', icon: '🐙', desc: 'Grote vlekken in beeld' },
  bom:      { name: 'Tikkende tijdbom', icon: '💣', desc: 'Raak de bommetjes niet aan' },
  monster:  { name: 'Knabbelmonster', icon: '👾', desc: 'Eet letters van de antwoorden op' },
  warboel:  { name: 'Warboel', icon: '🌀', desc: 'Alle letters door elkaar' },
  ballen:   { name: 'Sneeuwballengevecht', icon: '⛄', desc: 'Sneeuwballen vliegen in beeld' },
  omgekeerd:{ name: 'Omgekeerde wereld', icon: '🙃', desc: 'Alles op zijn kop' },
  dans:     { name: 'Stoelendans', icon: '💃', desc: 'Antwoorden wisselen van plek' },
  donker:   { name: 'Stroomstoring', icon: '💡', desc: 'Licht uit! Tik op de lamp' },
  krimp:    { name: 'Krimpwas', icon: '🐜', desc: 'Piepkleine antwoorden' }
};
const POWERS = {
  dubbel: { name: 'Dubbele dosis', icon: '💥', desc: 'Kies twee straffen voor één speler', rare: true },
  schild: { name: 'Kerstschild', icon: '🛡️', desc: 'Blokkeert straffen voor de volgende vraag', self: true },
  karma:  { name: 'Karma', icon: '🔁', desc: 'Stuurt een straf terug naar de afzender', self: true, rare: true }
};
const FX_IDS = Object.keys(FX);

const HIT = {
  ijs: ['{a} heeft {b} een ijskoude verrassing bezorgd!', '{b} staat op de vriesstand, met dank aan {a}!'],
  storm: ['Code oranje voor {b}! {a} stuurt een sneeuwstorm.', '{a} laat het flink sneeuwen bij {b}!'],
  cadeau: ['Dat wordt cadeautjes uitpakken, {b}! Groetjes van {a}.', '{a} geeft {b} veel te veel cadeautjes!'],
  inkt: ['{a} knoeit inkt over het scherm van {b}!', 'Vlekken! {b} mag poetsen dankzij {a}.'],
  bom: ['Tik tik tik... {a} legt bommetjes neer bij {b}!', 'Voorzichtig, {b}! {a} speelt met vuurwerk.'],
  monster: ['{a} laat het knabbelmonster los op {b}!', '{b} heeft bezoek van een hongerig monster. Dank je, {a}!'],
  warboel: ['{a} husselt alle letters van {b} door elkaar!', 'Snap jij het nog, {b}? {a} vindt het grappig.'],
  ballen: ['{a} bekogelt {b} met sneeuwballen!', 'Bukken, {b}! {a} gooit raak.'],
  omgekeerd: ['{a} zet de wereld van {b} op zijn kop!', 'Even op je hoofd staan, {b}! Bedankt, {a}.'],
  dans: ['{a} zet de muziek aan: stoelendans voor {b}!', 'Bij {b} gaan de antwoorden aan de wandel door {a}!'],
  donker: ['{a} trekt bij {b} de stekker eruit!', 'Wie heeft het licht uitgedaan, {b}? Dat was {a}!'],
  krimp: ['{a} heeft de antwoorden van {b} te heet gewassen!', 'Leesbril erbij, {b}! Met dank aan {a}.']
};
const TXT = {
  dubbel: ['{a} geeft {b} de volle laag!', 'Pas op, {b}! Daar komt de dubbele dosis van {a}!', 'Zelfs met kerst kent {a} geen genade voor {b}!'],
  schild: ['{b} schuilt achter het Kerstschild. Jammer, {a}!', 'Boing! De straf van {a} ketst af op {b}.'],
  karma: ['Karma is een prachtig ding! {a} krijgt de eigen straf terug van {b}.', 'Retour afzender! {b} stuurt de straf terug naar {a}.'],
  leider: ['De koploper wordt onder vuur genomen! {a} pakt {b} aan.', '{a} zaagt aan de stoelpoten van koploper {b}!'],
  wraak: ['{a} slaat genadeloos terug! {b} is de klos.', 'Wraak is zoet als kerststol: {a} pakt {b} terug!']
};
const rnd = (a) => a[Math.floor(Math.random() * a.length)];
const fill = (t, a, b) => t.replace(/\{a\}/g, () => a).replace(/\{b\}/g, () => b);
module.exports = { FX, POWERS, FX_IDS, hitText: (fx, a, b) => fill(rnd(HIT[fx]), a, b), specialText: (k, a, b) => fill(rnd(TXT[k]), a, b) };
