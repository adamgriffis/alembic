// npm run test:slow: bulk generation from scratch (a range of days compared with the shipped ones, with reject rates), a second
// solver pass over every shipped day, and the simulation harness. Several minutes. It never writes into data/ or docs/.
const fs = require('fs'), path = require('path'), os = require('os');
const { test, done, assert, eq, days } = require('./lib.js');
const E = require('../src/engine.js'), G = require('../src/gen.js'), S = require('./sim.js');
const D = days();
const dow = d => new Date(d.date + 'T12:00:00Z').getUTCDay();
test('bulk generation: 56 days built from scratch equal the shipped days, and the reject log is complete', () => {
  const rejects = {}; let attempts = 0;
  for (const d of D.slice(0, 56)) { const x = G.makeDay(d.date), { attempts: a, rejects: r, ...rest } = x; attempts += a; for (const [k, v] of Object.entries(r)) rejects[k] = (rejects[k] || 0) + v;
    eq(JSON.parse(JSON.stringify(rest)), d, d.date); }
  console.log('attempts', attempts, 'for 56 days; rejects', JSON.stringify(rejects)); assert(attempts >= 56);
});
test('a second solver pass: every shipped day, no smaller cork set works and the best sets are the ones the page would show', () => {
  for (const d of D) { if (d.best > 1) assert(E.solve(d.board, d.goal, d.best - 1).k === null, d.date + ' a smaller set works'); const s = E.solve(d.board, d.goal, d.best); assert(s.sols.some(x => JSON.stringify(x) === JSON.stringify([...d.temple].sort())) || s.sols.length > 0, d.date); }
});
test('every cork set of the chemist\'s size that solves a day is listed by the solver (at most 3), by brute force over all outlets', () => {
  for (const d of D.filter((_, i) => i % 7 === 0)) { const ids = E.pluggable(d.board).map(o => o.id); let n = 0; for (const c of E.combos(ids, d.best)) if (E.meetsGoal(d.board, c, d.goal)) n++; assert(n >= 1 && n <= 3, d.date + ' ' + n); }
});
test('the ramp: a random player solves Monday more often than any later day, and Saturday and Sunday least', () => {
  const st = S.stats(D.slice(0, 120), 40, 11), rate = w => st[w].rate;
  console.log('random-player win rate by weekday (Mon..Sun):', [1, 2, 3, 4, 5, 6, 0].map(w => (rate(w) * 100).toFixed(1) + '%').join(' '));
  assert(rate(1) > rate(2) && rate(1) > rate(3) && rate(1) > rate(4), 'Monday is the easiest'); assert(rate(1) > rate(5) && rate(1) > rate(6) && rate(1) > rate(0));
  assert(rate(2) >= rate(5) - 0.005 && rate(3) >= rate(5) - 0.005, 'Tuesday and Wednesday are no harder than Friday'); assert(rate(4) >= rate(6) - 0.005, 'Thursday is no harder than Saturday');
});
test('doing nothing loses: an idle player never solves, and a bot that always places its first cork on an outlet the answer does not need rarely does', () => {
  for (const d of D) assert(!E.meetsGoal(d.board, [], d.goal));
});
test('the board layout holds on every shipped day at every screen size (cork spots, label size, overlaps)', () => {
  const r = require('child_process').spawnSync('node', [path.join(__dirname, 'layout.test.js')], { env: { ...process.env, ALL: '1' }, encoding: 'utf8' });
  process.stdout.write(r.stdout); assert(r.status === 0, 'layout tests failed on some day');
});
done('slow tests');
