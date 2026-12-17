// npm run generate -- --from 2026-12-17 --to 2027-12-31 [--out data/days.json] [--log data/generation-log.json]
// Builds every day in the range with src/gen.js and writes the days and a log of attempts and reject reasons.
// Days are seeded by date, so running it again gives the same days. It writes only the two files named (default: under data/).
const fs = require('fs'), path = require('path');
const { makeDay, FIRST_DAY } = require('../src/gen.js');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const root = path.join(__dirname, '..');
const from = arg('from', FIRST_DAY), to = arg('to', '2027-12-31');
const out = path.resolve(root, arg('out', 'data/days.json')), logFile = path.resolve(root, arg('log', 'data/generation-log.json'));
const days = [], log = [];
for (let d = new Date(from + 'T12:00:00Z'); d <= new Date(to + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1)) {
  const date = d.toISOString().slice(0, 10), t0 = Date.now(), day = makeDay(date);
  log.push({ date, day: day.day, attempts: day.attempts, ms: Date.now() - t0, rejects: day.rejects, decoys: day.decoys, best: day.best, solutions: day.solutions.length });
  const { attempts, rejects, ...keep } = day; days.push(keep);
}
fs.writeFileSync(out, JSON.stringify(days));
fs.writeFileSync(logFile, JSON.stringify(log));
console.log(`wrote ${days.length} days (${from} to ${to}) to ${path.relative(root, out)}`);
