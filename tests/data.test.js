// Data tests: every shipped day is a valid puzzle. The solver re-proves each one; doing nothing never solves.
const { test, done, assert, eq, days } = require('./lib.js');
const E = require('../src/engine.js'), G = require('../src/gen.js');
const D = days();
const dow = d => new Date(d.date + 'T12:00:00Z').getUTCDay();
const nT = d => E.terraces(d.board).length;
test('days run from number 1 on 2026-12-17 to at least 2027-06-13, one a day with no gaps', () => {
  eq(D[0].date, '2026-12-17'); eq(D[0].number, 1); assert(D[D.length - 1].date >= '2027-06-13', 'runway');
  D.forEach((d, i) => { eq(d.number, i + 1); if (i) eq(Date.parse(d.date + 'T12:00:00Z') - Date.parse(D[i - 1].date + 'T12:00:00Z'), 86400000, d.date); });
});
test('the day name and the ramp match the weekday (spec weekly ramp)', () => {
  const ramp = { 1: [6, 6, 1, 1, 2], 2: [7, 7, 2, 2, 3], 3: [7, 8, 2, 2, 3], 4: [8, 9, 2, 3, 4], 5: [9, 9, 3, 3, 4], 6: [9, 10, 3, 3, 4], 0: [10, 10, 3, 3, 5] };
  for (const d of D) { const [lo, hi, b1, b2, tray] = ramp[dow(d)]; assert(nT(d) >= lo && nT(d) <= hi, `${d.date} flasks ${nT(d)}`); assert(d.best >= b1 && d.best <= b2, d.date + ' best'); eq(d.tray, tray, d.date + ' tray');
    eq(d.day, new Date(d.date + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })); }
});
test('the tray holds at least one cork more than the chemist\'s best', () => { for (const d of D) assert(d.tray >= d.best + 1, d.date); });
test("doing nothing in step 2 never solves, on every day", () => { for (const d of D) assert(!E.meetsGoal(d.board, [], d.goal), d.date + ' idle player wins'); });
test("the chemist's corks solve every day, and no smaller set does", () => {
  for (const d of D) { assert(E.meetsGoal(d.board, d.temple, d.goal), d.date + ' corks do not solve'); eq(d.temple.length, d.best); const s = E.solve(d.board, d.goal, d.best); eq(s.k, d.best, d.date + ' solver minimum'); assert(s.sols.length >= 1 && s.sols.length <= 3, d.date + ' best sets ' + s.sols.length);
    assert(d.temple.every(id => !d.board.closed.includes(id)), 'a cork on a shut tap'); }
});
test('step 1 has one clear answer, at least 10% ahead; the goal flask is never that answer', () => {
  for (const d of D) { const r = E.run(d.board, [], 2); assert(!r.events[0].tie, d.date + ' tie'); eq(r.events[0].ids[0], d.first); assert(E.num(r.events[1].t) >= 1.1 * E.num(r.events[0].t), d.date + ' margin');
    if (d.goal.kind === 'target') assert(d.goal.target !== d.first, d.date + ' goal is the step 1 answer'); }
});
test('with the chemist\'s corks the goal fills clearly first (10% margin), or the order has clear gaps', () => {
  for (const d of D) { const n = d.goal.kind === 'order' ? d.goal.order.length : 1, r = E.run(d.board, d.temple, n + 1);
    assert(r.events.slice(0, n + 1).every(e => !e.tie), d.date + ' tie'); r.events.slice(1, n + 1).forEach((e, i) => assert(E.num(e.t) >= 1.1 * E.num(r.events[i].t), d.date + ' gap'));
    if (d.goal.kind === 'target') eq(r.events[0].ids[0], d.goal.target); else eq(r.events.slice(0, n).map(e => e.ids[0]), d.goal.order); }
});
test('Sunday asks for an order of three flasks; every other day asks for one flask', () => { for (const d of D) { eq(d.goal.kind, dow(d) === 0 ? 'order' : 'target', d.date); if (d.goal.kind === 'order') { eq(d.goal.order.length, 3); eq(new Set(d.goal.order).size, 3); } } });
test('Wednesday: the goal flask has its own side arm; Thursday to Sunday: a tap is shut at the start; before that none', () => {
  for (const d of D) { if (dow(d) === 3) assert(d.board.nodes[d.goal.target].drain, d.date); eq(d.board.closed.length, [4, 5, 6, 0].includes(dow(d)) ? 1 : 0, d.date); }
});
test('every day from Tuesday has a decoy on the board, and the decoy list is true to the board', () => {
  for (const d of D) { const found = G.decoys(d.board, d.goal, d.first); eq(found, d.decoys, d.date); if (dow(d) !== 1) assert(found.some(k => !['trapCork', 'targetArm'].includes(k)), d.date + ' no decoy: ' + found); }
});
test('boards are well formed: flask sizes, shares, side arm heights, names, shape', () => {
  for (const d of D) { const b = d.board, seen = new Set();
    for (const id of E.terraces(b)) { const t = b.nodes[id]; assert([2, 3, 4, 6, 8, 9, 12].includes(t.w * t.d), d.date + ' size ' + t.w * t.d); assert(E.NAMES.includes(t.name) && !seen.has(t.name), 'name'); seen.add(t.name);
      if (t.drain) { assert(t.dh >= 1 && t.dh < t.d, 'arm height'); assert(t.drain !== 'river'); } }
    const { chan } = E.flows(b, new Set(), new Set()); for (const f of Object.values(chan)) assert(f.d <= 8, d.date + ' share below one eighth');
    assert(b.cols <= 6 && b.rows <= 7, d.date + ' board shape ' + b.cols + 'x' + b.rows); assert(b.nodes.S.kind === 'spring' && b.nodes[b.nodes.S.out].kind === 'divider', 'the reservoir feeds a Y-tube first'); }
});
test('a Sunday board has ten flasks (the size the layout test uses)', () => { assert(D.filter(d => dow(d) === 0).every(d => nT(d) === 10)); });
test('the generator is deterministic: the same date gives the same day, and it still matches the shipped one', () => {
  for (const d of [D[0], D[3], D[40], D[179]]) { const x = G.makeDay(d.date), { attempts, rejects, ...rest } = x; eq(JSON.parse(JSON.stringify(rest)), d, d.date); }
});
test('the generator pure core loads with no browser or disk: engine, gen and practice need only each other', () => {
  const fs = require('fs'), path = require('path');
  for (const f of ['engine.js', 'gen.js', 'practice.js', 'text.js']) { const t = fs.readFileSync(path.join(__dirname, '../src', f), 'utf8'); assert(!/\brequire\(['"]fs['"]\)|\bprocess\.|Date\.now|new Date\(\)|document\.|localStorage/.test(t), f + ' touches the outside world'); }
});
done('data tests');
