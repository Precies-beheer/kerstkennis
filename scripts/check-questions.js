'use strict';
const { load, validate } = require('../src/questions');
const list = load(), err = validate(list);
const tel = (k) => { const o = {}; list.forEach((q) => { o[q[k]] = (o[q[k]] || 0) + 1; }); return o; };
console.log(`${list.length} vragen`);
for (const k of ['type', 'moeilijkheid', 'doelgroep', 'categorie']) console.log(k, tel(k));
if (err.length) { console.error(`\n${err.length} fout(en):\n` + err.join('\n')); process.exit(1); }
console.log('Alles in orde.');
