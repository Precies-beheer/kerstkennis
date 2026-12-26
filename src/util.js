'use strict';
const crypto = require('crypto');
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
function shuffle(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function weighted(items, w) {
  let tot = 0; const ws = items.map((i) => { const x = Math.max(0, w(i)); tot += x; return x; });
  let r = Math.random() * tot;
  for (let i = 0; i < items.length; i++) { r -= ws[i]; if (r <= 0) return items[i]; }
  return items[items.length - 1];
}
const token = () => crypto.randomBytes(24).toString('base64url');
const LETTERS = 'BCDFGHJKMNPRSTVWXZ';
const code = () => { let s = ''; for (let i = 0; i < 4; i++) s += LETTERS[crypto.randomInt(LETTERS.length)]; return s; };
function sameToken(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
module.exports = { rand, pick, shuffle, weighted, token, code, sameToken };
