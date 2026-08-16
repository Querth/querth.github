#!/usr/bin/env node
/*
 * Generates valid PixelPrep Pro license keys.
 *
 * Run this on your own machine (never in the browser) to produce a batch
 * of keys you can hand out to buyers. Every key it prints will pass the
 * verifyLicense() check in app.js, because it uses the exact same checksum
 * formula.
 *
 * Usage:
 *   node generate-keys.js           # 20 keys
 *   node generate-keys.js 100       # 100 keys
 *   node generate-keys.js 1 --csv   # 1 key, no header, easy to paste
 */

var CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

function randomBody() {
  var body = '';
  for (var i = 0; i < 11; i++) {
    body += CHARS[Math.floor(Math.random() * CHARS.length)];
  }
  return body;
}

function checksum(body) {
  var sum = 0;
  for (var i = 0; i < body.length; i++) {
    sum += body.charCodeAt(i) * (i + 1);
  }
  return CHARS[sum % CHARS.length];
}

function makeKey() {
  var body = randomBody();
  return 'PXP' + body + checksum(body);
}

function formatted(key) {
  // Cosmetic grouping only — verifyLicense() strips non-alphanumerics
  // before checking, so "PXP-ABCDE-12345-FT" and "PXPABCDE12345FT" both work.
  return key.slice(0, 3) + '-' + key.slice(3, 8) + '-' + key.slice(8, 13) + '-' + key.slice(13);
}

var count = parseInt(process.argv[2], 10) || 20;
var csv = process.argv.includes('--csv');

var seen = new Set();
var keys = [];
while (keys.length < count) {
  var key = makeKey();
  if (seen.has(key)) continue;   // astronomically unlikely, but be safe
  seen.add(key);
  keys.push(key);
}

if (!csv) {
  console.log('Generated ' + count + ' PixelPrep Pro key(s):\n');
}
keys.forEach(function (key) {
  console.log(formatted(key));
});
