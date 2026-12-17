// Engine tests: one test per liquid rule (spec "Water rules"), the exact-fraction clock, scoring, and the preview invariant.
const { test, done, assert, eq, days } = require('./lib.js');
const E = require('../src/engine.js');
const D = days();
const fl = (name, w, d, spill = ['river'], extra = {}) => ({ kind: 'terrace', name, w, d, drain: null, spill, ...extra });
const board = (nodes, closed = []) => ({ start: 'S', closed, nodes });
const first = (b, plugs = []) => E.run(b, plugs, 1).events[0];

test('rule 1: the reservoir sends out a steady, whole flow into its first tube', () => {
  const b = board({ S: { kind: 'spring', out: 'A' }, A: fl('A', 2, 2) });
  const chan = E.preview(b); eq(chan['S>A'], E.F(1)); eq(E.run(b, [], 1).segments[0].fill.A, E.F(1));
});
test('rule 2: liquid fills a flask from the bottom up, in proportion to what it has taken in', () => {
  const b = board({ S: { kind: 'spring', out: 'A' }, A: fl('A', 2, 2) }); const r = E.run(b, [], 1);
  const lv = [0, 1, 2, 3, 4].map(t => E.stateAt(b, r, t).lvl.A); eq(lv, [0, .25, .5, .75, 1]);
});
test('rule 3: a flask with an open side arm fills to the arm, then passes all new liquid on and never fills up', () => {
  const b = board({ S: { kind: 'spring', out: 'A' }, A: fl('A', 2, 3, ['B'], { drain: 'B', dh: 1 }), B: fl('B', 3, 1) });
  const r = E.run(b, [], 2); eq(r.events.map(e => e.ids), [['B']]); eq(E.num(r.segments[0].t1), E.drainVol(b.nodes.A)); // the arm is reached after w*dh squares
  assert(!E.flows(b, new Set(), new Set(), new Set(['A'])).fill.A, 'no liquid stays in A once it is at its arm'); eq(E.flows(b, new Set(), new Set(), new Set(['A'])).fill.B, E.F(1));
  assert(!E.run(b, [], 9).events.some(e => e.ids.includes('A')), 'A never fills up');
  eq(E.drainVol(b.nodes.A), 2, 'the number beside the arm is width times arm height');
});
test('rule 4: a flask with no open side arm, or a corked one, fills to the lip and is then filled', () => {
  const b = board({ S: { kind: 'spring', out: 'A' }, A: fl('A', 2, 3, ['B'], { drain: 'B', dh: 1 }), B: fl('B', 3, 1) });
  eq(first(b, ['A.drain']).ids, ['A']); eq(E.num(first(b, ['A.drain']).t), E.size(b.nodes.A));
  const c = board({ S: { kind: 'spring', out: 'A' }, A: fl('A', 2, 2) }); eq(first(c).ids, ['A']);
});
test('rule 5: a filled flask sends all new liquid out of its open overflow spouts', () => {
  const b = board({ S: { kind: 'spring', out: 'A' }, A: fl('A', 1, 1, ['B']), B: fl('B', 3, 1) });
  const r = E.run(b, [], 2); eq(r.events.map(e => e.ids), [['A'], ['B']]);
  eq(E.flows(b, new Set(), new Set(['A'])).fill.B, E.F(1)); eq(E.num(r.events[1].t), E.size(b.nodes.A) + E.size(b.nodes.B));
});
test('rule 6: two open outlets split the liquid equally, at a Y-tube and at a pair of spouts', () => {
  const b = board({ S: { kind: 'spring', out: 'D' }, D: { kind: 'divider', out: ['A', 'B'] }, A: fl('A', 2, 1), B: fl('B', 2, 1) });
  eq(E.preview(b)['D>A'], E.F(1, 2)); eq(E.preview(b)['D>B'], E.F(1, 2));
  const c = board({ S: { kind: 'spring', out: 'A' }, A: fl('A', 1, 1, ['B', 'C']), B: fl('B', 4, 1), C: fl('C', 4, 1) });
  const f = E.flows(c, new Set(), new Set(['A'])); eq([f.fill.B, f.fill.C], [E.F(1, 2), E.F(1, 2)]);
});
test('rule 7: a cork closes one outlet, and all the liquid of a Y-tube goes down the other branch', () => {
  const b = board({ S: { kind: 'spring', out: 'D' }, D: { kind: 'divider', out: ['A', 'B'] }, A: fl('A', 2, 1), B: fl('B', 3, 1) });
  eq(E.preview(b, ['D>A'])['D>B'], E.F(1)); assert(!E.preview(b, ['D>A'])['D>A'], 'a corked outlet passes nothing');
  eq(first(b).ids, ['A']); eq(first(b, ['D>A']).ids, ['B']);
  const c = board({ S: { kind: 'spring', out: 'A' }, A: fl('A', 1, 1, ['B']), B: fl('B', 3, 1) }); assert(!E.flows(c, new Set(['A>B']), new Set(['A'])).fill.B, 'a corked spout passes nothing');
});
test('rule 8: a filled flask with no open overflow spout lets new liquid run into the trough', () => {
  const b = board({ S: { kind: 'spring', out: 'A' }, A: fl('A', 1, 1, ['B']), B: fl('B', 3, 1) });
  const f = E.flows(b, new Set(['A>B']), new Set(['A'])); eq(f.fill, {}); eq(E.run(b, ['A>B'], 3).events.length, 1);
  const c = board({ S: { kind: 'spring', out: 'A' }, A: fl('A', 1, 1) }); eq(E.run(c, [], 3).events.length, 1, 'spilling into the trough ends the run');
});
test('rule 9: a flask fills when it has taken in its size, so a share of one over 2^n takes size times 2^n', () => {
  const whole = board({ S: { kind: 'spring', out: 'A' }, A: fl('A', 3, 2) });
  const half = board({ S: { kind: 'spring', out: 'D' }, D: { kind: 'divider', out: ['A', 'B'] }, A: fl('A', 3, 2), B: fl('B', 12, 1) });
  const eighth = board({ S: { kind: 'spring', out: 'D' }, D: { kind: 'divider', out: ['D2', 'B'] }, D2: { kind: 'divider', out: ['D3', 'C'] }, D3: { kind: 'divider', out: ['A', 'E'] }, A: fl('A', 3, 2), B: fl('B', 40, 1), C: fl('C', 40, 1), E: fl('E', 40, 1) });
  eq(E.num(first(whole).t), 6); eq(E.num(first(half).t), 12); eq(E.num(first(eighth).t), 6 * 8);
  eq(E.run(half, [], 1).segments[0].fill.A, E.F(1, 2));
});
test('rule 10: a tie never counts, for the first flask or for an order', () => {
  const b = board({ S: { kind: 'spring', out: 'D' }, D: { kind: 'divider', out: ['A', 'B'] }, A: fl('A', 2, 1), B: fl('B', 2, 1) });
  const e = first(b); eq(e.ids, ['A', 'B']); eq(e.tie, true); assert(!E.meetsGoal(b, [], { kind: 'target', target: 'A' }));
  assert(!E.meetsGoal(b, [], { kind: 'order', order: ['A', 'B'] }));
});
test('an order goal needs each flask to fill in turn', () => {
  const b = board({ S: { kind: 'spring', out: 'D' }, D: { kind: 'divider', out: ['A', 'B'] }, A: fl('A', 1, 1, ['river']), B: fl('B', 3, 1, ['river']) });
  assert(E.meetsGoal(b, [], { kind: 'order', order: ['A', 'B'] })); assert(!E.meetsGoal(b, [], { kind: 'order', order: ['B', 'A'] }));
});
test('a tap shut at the start passes nothing, cannot be corked, and the solver never uses it', () => {
  const b = board({ S: { kind: 'spring', out: 'D' }, D: { kind: 'divider', out: ['A', 'B'] }, A: fl('A', 2, 1), B: fl('B', 3, 1) }, ['D>A']);
  assert(!E.pluggable(b).some(o => o.id === 'D>A')); assert(E.pluggable(b).length < E.outlets(b).length);
  eq(first(b).ids, ['B']); assert(!E.solve(b, { kind: 'target', target: 'B' }, 2).sols.some(s => s.includes('D>A')));
});
test('time is kept in whole numbers: every flood time in every shipped day is an integer', () => {
  for (const d of D) { const r = E.run(d.board, d.temple, 4); for (const e of r.events) eq(e.t.d, 1, d.date + ' has a fractional time'); }
});
test('scoring follows the spec table', () => {
  const S = E.SCORE; eq([S.guess, S.solve, S.extra, S.failed, S.floor, S.runs], [30, 70, 10, 15, 20, 3]);
  eq(E.score({ guessRight: true, solved: true, plugs: 2, best: 2, failedRuns: 0 }).total, 100);
  eq(E.score({ guessRight: false, solved: true, plugs: 2, best: 2, failedRuns: 0 }).total, 70);
  eq(E.score({ guessRight: true, solved: true, plugs: 3, best: 2, failedRuns: 1 }).s2, 45);
  eq(E.score({ guessRight: true, solved: true, plugs: 5, best: 1, failedRuns: 2 }).s2, 20, 'the floor');
  eq(E.score({ guessRight: true, solved: false, plugs: 0, best: 2, failedRuns: 3 }).total, 30);
});
test('the preview is the run: the flow shown before a run equals the first segment, for random cork sets on every day', () => {
  let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (const d of D) for (let k = 0; k < 3; k++) {
    const ids = E.pluggable(d.board).map(o => o.id), n = Math.floor(rnd() * Math.min(d.tray, ids.length) + 1), set = [];
    while (set.length < n) { const id = ids[Math.floor(rnd() * ids.length)]; if (!set.includes(id)) set.push(id); }
    const run = E.run(d.board, set, 1); if (!run.segments.length) continue;
    eq(JSON.stringify(E.preview(d.board, set)), JSON.stringify(run.segments[0].chan), d.date + ' ' + set.join());
  }
});
test('every legal cork is offered and nothing else is: pluggable = outlets minus the shut taps', () => {
  for (const d of D) { const all = E.outlets(d.board).map(o => o.id), ok = E.pluggable(d.board).map(o => o.id), shut = d.board.closed || [];
    eq(ok.sort(), all.filter(i => !shut.includes(i)).sort(), d.date); for (const id of ok) assert(E.run(d.board, [id], 1) !== null); }
});
done('engine tests');
