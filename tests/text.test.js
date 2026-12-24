// Text tests: no number is typed into a sentence, plurals agree, control names match their labels, rule text matches the engine.
const fs = require('fs'), path = require('path');
const { test, done, assert, eq, days } = require('./lib.js');
const E = require('../src/engine.js'), T = require('../src/text.js'), P = require('../src/practice.js');
const src = fs.readFileSync(path.join(__dirname, '../src/text.js'), 'utf8');
const page = fs.readFileSync(path.join(__dirname, '../src/page.html'), 'utf8');
const D = days(), L = T.LABELS;
const NUMBER_WORDS = /\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|twenty|thirty|hundred|once|twice|thrice|single|second|third|half|pair|dozen|quarter|eighth)\b/i;
// "first" is allowed only in the phrase for the game's own idea: a flask that "fills first".
const strip = s => s.replace(/\b(fills?|filled|fill up) first\b/gi, '').replace(/'/g, '');

// The prose in text.js is every string literal and template literal. Drop the ${...} holes, then look for digits and number words.
function proseOf(code) {
  const out = []; const re = /`((?:[^`\\]|\\.|\$\{(?:[^{}]|\{[^{}]*\})*\})*)`|'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"/g; let m;
  const noComments = code.split('\n').filter(l => !/\/\/ helper$/.test(l)).map(l => l.replace(/^\s*\/\/.*$/, '').replace(/\s\/\/ .*$/, '')).join('\n');
  while ((m = re.exec(noComments))) { const s = (m[1] ?? m[2] ?? m[3] ?? ''); out.push(s.replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g, '')); }
  return out;
}
const typedNumber = s => /\d/.test(s) || /\b(first)\b/i.test(strip(s)) || NUMBER_WORDS.test(strip(s));
test('no digit or number word is typed into a line of text', () => {
  const bad = proseOf(src).filter(typedNumber);
  assert(!bad.length, 'typed numbers in text.js: ' + JSON.stringify(bad.slice(0, 5)));
});
test('the scanner itself finds a typed number', () => {
  assert(proseOf('const x = `You have 3 corks`;').some(typedNumber)); assert(proseOf("const y = 'two flasks';").some(typedNumber)); assert(proseOf("const y = 'on the first run';").some(typedNumber));
  assert(!proseOf('const z = `${n} corks`;').some(typedNumber)); assert(!proseOf("const w = 'Which flask fills first?';").some(typedNumber));
});
test('the page itself types no number into a sentence either', () => {
  const body = page.slice(page.indexOf('<body>'), page.indexOf('<script>/*ENGINE*/'));
  const visible = body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert(!/\d/.test(visible), 'a digit in the page text: ' + visible.match(/.{0,20}\d.{0,20}/)); assert(!NUMBER_WORDS.test(visible), 'a number word in the page text');
  const script = page.slice(page.indexOf('<script>\n(() =>'));
  const lits = proseOf(script.replace(/\/\*[\s\S]*?\*\//g, '')).filter(s => /[A-Za-z]{3,} [A-Za-z]{3,}/.test(s) && !/[<>{};=]|function|=>/.test(s));
  const bad = lits.filter(typedNumber); assert(!bad.length, 'typed numbers in page.html strings: ' + JSON.stringify(bad.slice(0, 4)));
});
test('plural and verb helpers', () => {
  eq(T.plural(1, 'cork'), '1 cork'); eq(T.plural(0, 'cork'), '0 corks'); eq(T.plural(2, 'cork'), '2 corks'); eq(T.plural(1, 'run'), '1 run');
  eq(T.times(1), 'once'); eq(T.times(2), 'twice'); eq(T.times(5), '5 times'); eq(T.isAre(1), 'is'); eq(T.isAre(3), 'are');
  eq(T.onRun(1), 'on the first run'); eq(T.onRun(3), 'on the third run');
  eq(T.trayFull(1), 'All 1 cork is placed. Lift a cork to move it.'); eq(T.trayFull(4), 'All 4 corks are placed. Lift a cork to move it.');
  eq(T.list(['A']), 'A'); eq(T.list(['A', 'B']), 'A and B'); eq(T.list(['A', 'B', 'C']), 'A, B and C');
});
test('text that names a control uses its exact label', () => {
  assert(T.step1Goal.includes(L.lock)); assert(T.tutorial(P.facts())[3].body.includes(L.open)); assert(T.RULES.length && T.GLOSS.find(g => g[0] === 'Run')[1].includes(L.open));
  assert(T.tutorial(P.facts())[4].body.includes(L.rules)); assert(T.step1None.length > 5); eq(L.toStep2, 'Go to step 2');
  assert(T.openWhy(D[0].board, 'T0').startsWith('Place a cork.'));
  eq([L.how, L.rules, L.lock, L.open, L.skip, L.replay, L.share], ['How to play', 'Rules', 'Lock in guess', 'Open the tap', 'Skip', 'Replay run', 'Share']);
});
test('the Alembic word map holds: no old Subak or Ballast words in any text', () => {
  const all = [src, page.slice(page.indexOf('<body>'), page.indexOf('<script>/*ENGINE*/')), JSON.stringify(T.tutorial(P.facts()))].join('\n');
  for (const w of ['temple', 'terrace', 'priest', 'spillway', 'plug', 'Subak', 'flood', 'weir', 'river', 'rice', 'divider']) {
    const hits = all.split('\n').filter(l => new RegExp('\\b' + w, 'i').test(l) && !/^\s*\/\/|\/\*|kind|\bdrain\b|\.divider|'divider'|'terrace'|river'|T0|id\b/.test(l));
    assert(!hits.length, `old word "${w}" in player text: ` + hits[0]);
  }
  assert(/Flask|Reservoir|Side arm|Cork|Chemist/.test(src));
});
test('every rule line is backed by an engine fact (spot-checks the numbers the text gives)', () => {
  eq(T.RULES.length, 10);
  // rule 9's example: the size on half the reservoir takes twice as long as on the whole reservoir
  const A = (n, w, d) => ({ kind: 'terrace', name: n, w, d, drain: null, spill: ['river'] });
  const whole = { start: 'S', closed: [], nodes: { S: { kind: 'spring', out: 'A' }, A: A('A', T.EX.size, 1) } };
  const half = { start: 'S', closed: [], nodes: { S: { kind: 'spring', out: 'D' }, D: { kind: 'divider', out: ['A', 'B'] }, A: A('A', T.EX.size, 1), B: A('B', 99, 1) } };
  const w = E.num(E.run(whole, [], 1).events[0].t), h = E.num(E.run(half, [], 1).events[0].t);
  eq(h / w, 2); assert(T.RULES[8].includes(T.times(h / w)) && T.RULES[8].includes(E.shareText(E.run(half, [], 1).segments[0].fill.A)) && T.RULES[8].includes(T.squares(T.EX.size)));
  // the glossary names the numbers it states
  eq(E.SCORE.runs, T.MAX_RUNS); assert(T.GLOSS.find(g => g[0] === 'Run')[1].includes(T.plural(E.SCORE.runs, 'run')));
  assert(T.scoreRule.includes(E.SCORE.guess + ' points') && T.scoreRule.includes(E.SCORE.extra + ' points') && T.scoreRule.includes(E.SCORE.failed + ' points') && T.scoreRule.includes(E.SCORE.floor + ' points') && T.scoreRule.includes(String(E.SCORE.total)));
  // the rules say "two" ways: every Y-tube has that many branches and no flask has more spouts
  for (const d of D) for (const id of Object.keys(d.board.nodes)) { const n = d.board.nodes[id]; if (n.kind === 'divider') eq(n.out.length, T.BRANCHES); if (n.kind === 'terrace') assert(n.spill.length <= T.BRANCHES); }
  assert(T.GLOSS.find(g => g[0] === 'Y-tube')[1].includes('two branches') && T.RULES[5].includes('Two open spouts') && T.GLOSS.find(g => g[0] === 'Split')[1].startsWith('Two open'));
  assert(T.TERMS.length === T.GLOSS.length && new Set(T.TERMS).size === T.TERMS.length);
  for (const t of ['Reservoir', 'Flask', 'Size', 'Y-tube', 'Side arm', 'Overflow spout', 'Cork', 'Shut tap', 'Filled', 'Run', "Chemist's best"]) assert(T.TERMS.includes(t), t);
});
test('the tutorial opens with the premise and the goal before any mechanic, and its examples come from the engine', () => {
  const f = P.facts(), pages = T.tutorial(f);
  assert(/chemist/.test(pages[0].body) && /reservoir/.test(pages[0].body) && /flask/.test(pages[0].body) && !pages[0].body.includes(L.lock) && !pages[0].body.includes('÷'), 'page one is the premise, with no mechanic');
  assert(pages[1].body.includes(L.lock) === false && /Step 1/.test(pages[1].body) && /Step 2/.test(pages[1].body));
  eq(f.tie.tied, true); assert(pages[4].body.includes(T.flaskList(f.tie.board, f.tie.ids)) && pages[4].body.includes('tie'));
  for (const p of f.tie.parts) { eq(p.size / E.num(p.share), p.time); assert(pages[4].body.includes(`${p.size} ÷ ${E.shareText(p.share)} = ${p.time}`)); }
  // page three: the side arm number and what the practice run does
  eq(f.a.armSquares, E.drainVol(f.a.board.nodes.A)); assert(pages[2].body.includes(`number ${f.a.armSquares}`));
  const ev = E.run(f.a.board, [], 3).events; eq([f.a.first, f.a.next], [ev[0].ids[0], ev[1].ids[0]]); assert(!ev.some(e => e.ids.includes('A')), 'the flask with the open side arm never fills');
  // page four: the cork changes the winner
  assert(f.b.firstBefore !== f.b.firstAfter); eq(E.run(f.b.board, [f.b.cork], 1).events[0].ids[0], f.b.firstAfter);
  assert(pages[3].body.includes(T.flask(f.b.board, f.b.firstBefore)));
  eq(P.A.pos !== undefined && P.B.pos !== undefined, true);
  eq(E.terraces(P.A).length, 3); eq(E.terraces(P.B).length, 4);
});
const run1 = d => E.run(d.board, [], 1);
test('the step 1 result says who filled first and how, and follows right or wrong', () => {
  for (const d of D.slice(0, 60)) {
    const r = run1(d), f = r.events[0].ids[0], other = E.terraces(d.board).find(i => i !== f);
    const right = T.step1Result(d.board, r, f), wrong = T.step1Result(d.board, r, other);
    assert(right.right && right.text.startsWith('Right. ' + T.flask(d.board, f) + ' filled first: '), right.text);
    assert(!wrong.right && wrong.text.startsWith('Not this time. You picked ' + T.flask(d.board, other) + ', but ' + T.flask(d.board, f) + ' filled first: '), wrong.text);
    assert(right.text.includes(T.squares(E.size(d.board.nodes[f]))), 'the size is from the board');
    assert(/on (the whole reservoir|[½¼⅛]\S* of the reservoir)|side arms? of /.test(right.text), right.text);
  }
});
test('a run that follows a side arm says so, and one with a steady share names the share', () => {
  const b = P.A, r = E.run(b, [], 1); assert(T.howFilled(b, r, 'B').includes('after the side arm of Flask Alpha began passing liquid on'), T.howFilled(b, r, 'B'));
  const steady = D.find(d => { const r = run1(d), f = r.events[0].ids[0]; return r.segments.every(s => s.fill[f] && E.cmp(s.fill[f], r.segments[0].fill[f]) === 0); });
  assert(/ on (the whole reservoir|\S+ of the reservoir)$/.test(T.howFilled(steady.board, run1(steady), run1(steady).events[0].ids[0])));
});
test('a failed run says what happened, and what is left', () => {
  const d = D.find(x => x.goal.kind === 'target'), b = d.board, g = d.goal;
  const none = E.run(d.board, [], 1), wrongFirst = none.events[0].ids[0];
  const t1 = T.runFailed(b, g, none, 1); assert(t1.startsWith(`${T.flask(b, wrongFirst)} filled first, before ${T.flask(b, g.target)}.`) && t1.includes('2 runs left') && t1.includes('Your corks stay'), t1);
  assert(T.runFailed(b, g, none, 2).includes('1 run left') && !T.runFailed(b, g, none, 2).includes('1 runs'));
  assert(T.runFailed(b, g, none, 3).includes('last run') && T.runFailed(b, g, none, 3).includes("chemist's way"));
  const empty = { events: [] }; assert(T.runFailed(b, g, empty, 1).startsWith('No flask filled.'));
  const tie = { events: [{ ids: [wrongFirst, g.target], tie: true }] }; assert(T.runFailed(b, g, tie, 1).includes('at the same moment') && T.runFailed(b, g, tie, 1).includes("tie doesn't count"));
  const s = D.find(x => x.goal.kind === 'order'), r = E.run(s.board, [], 3); const t = T.runFailed(s.board, s.goal, r, 1);
  assert(t.startsWith('The order was ') && t.includes('The chemist asked for ' + T.orderText(s.board, s.goal.order)), t);
});
const O = (over = {}) => ({ guessRight: true, solved: true, corks: 2, best: 2, runs: 1, failed: 0, perfect: false, goal: { kind: 'target', target: 'T0' }, history: [], ...over });
const B0 = D[0].board;
test('the result line follows the outcome: perfect, solved, solved with spare corks, guess missed, not solved', () => {
  eq(T.resultLine(O({ perfect: true }), B0), "Perfect. You read the flow and matched the chemist's best.");
  eq(T.resultLine(O({ guessRight: false }), B0), "Solved on the first run with 2 corks, the same as the chemist's best. Your step 1 guess missed.");
  eq(T.resultLine(O({ corks: 3, runs: 2, failed: 1 }), B0), "Solved on the second run with 3 corks. The chemist's best was 2.");
  eq(T.resultLine(O({ corks: 1, best: 1, runs: 3, failed: 2 }), B0), "Solved on the third run with 1 cork, the same as the chemist's best.");
  const keys = ['T0', 'T1']; const h = [{ first: 'T1' }, { first: 'T1' }, { first: 'T1' }];
  const nf = T.resultLine(O({ solved: false, runs: 3, failed: 3, history: h, goal: { kind: 'target', target: 'T0' } }), { nodes: { T0: { name: 'Alpha' }, T1: { name: 'Beta' } } });
  eq(nf, "Not solved in 3 runs. Flask Beta filled first every time. The chemist's way used 2 corks.");
  const mixed = T.resultLine(O({ solved: false, runs: 3, history: [{ first: 'T1' }, { first: 'T2' }] }), { nodes: { T0: { name: 'Alpha' } } }); assert(mixed.includes('Flask Alpha never filled first'), mixed);
  assert(T.resultLine(O({ solved: false, runs: 3, history: [{ first: null }] }), B0).includes('No flask filled in any run.'));
  assert(T.resultLine(O({ solved: false, runs: 3, goal: { kind: 'order', order: [] }, history: [{ first: 'x' }] }), B0).includes("order never happened"));
  assert(!T.resultLine(O({ solved: false, runs: 3, history: [] }), B0).includes('every time'), 'a result held by the account says nothing about the runs');
  assert(!/par\b/.test(T.resultLine(O({ perfect: true }), B0)), 'Perfect shows no other term');
});
test('the share card has the spec shape and no fact', () => {
  const n = 12, date = '2026-12-31'; // a Thursday
  eq(T.share(O({ perfect: true }), date, n), 'Alembic #12 · Thu\nRead the flow 💧✅\nCorks 2 · run 1 of 3\n⚗️⚗️⚗️ Perfect\nalembic.adamgriffis.me');
  eq(T.share(O({ corks: 3, runs: 2 }), date, n), 'Alembic #12 · Thu\nRead the flow 💧✅\nCorks 3 · chemist best 2 · run 2 of 3\n⚗️⚗️ Solved\nalembic.adamgriffis.me');
  eq(T.share(O({ solved: false, runs: 3, guessRight: false }), date, n), 'Alembic #12 · Thu\nRead the flow 💧❌\nRuns 3 of 3 · chemist best 2\n⚗️ Not solved\nalembic.adamgriffis.me');
  assert(!/\b(did you know|fact|trivia)\b/i.test(src));
});
test('score head shows only Perfect when the score is perfect', () => {
  eq(T.scoreHead({ perfect: true }, 100), 'Perfect'); eq(T.scoreHead({ perfect: false }, 85), '85 / 100'); eq(T.scoreParts({ s1: 30, s2: 55 }), 'Step 1: 30 of 30 · Step 2: 55 of 70');
  eq(T.nextIn(372), 'Next puzzle in 6 h 12 min.');
});
test('hints name only parts that are on the board', () => {
  const by = dow => D.filter(d => new Date(d.date + 'T12:00:00Z').getUTCDay() === dow);
  for (const d of by(1)) if (E.outlets(d.board).some(o => o.type === 'drain')) assert(T.hint(d).startsWith('New today: side arms.'));
  for (const d of by(2)) { const h = T.hint(d), wide = E.terraces(d.board).map(i => E.size(d.board.nodes[i])).filter(s => s > 8); assert(wide.length ? h.includes(`${[...new Set(wide)].sort((a, b) => a - b).join(' and ')} squares`.replace(/(\d+) and (\d+) and (\d+)/, '$1, $2 and $3')) || h.includes('squares') : h === ''); }
  for (const d of by(3)) assert(d.goal.kind !== 'target' || !d.board.nodes[d.goal.target].drain || T.hint(d).includes('own side arm'));
  for (const d of by(4)) assert(!d.board.closed.length || T.hint(d).includes('shut tap')); for (const d of by(5)) eq(T.hint(d), '');
  for (const d of by(0)) assert(T.hint(d).startsWith('Sunday:'));
});
test('the Step 2 goal names the target flask or the order from the board', () => {
  const f = D.find(d => d.goal.kind === 'target'), s = D.find(d => d.goal.kind === 'order');
  assert(T.step2Goal(f).includes(`<b>${T.flask(f.board, f.goal.target)}</b>`) && T.step2Goal(f).includes('Tap a cork to lift it.'));
  assert(T.step2Goal(s).includes(`<b>${T.orderText(s.board, s.goal.order)}</b>`) && T.step2Goal(s).includes(T.plural(s.goal.order.length, 'flask')));
  eq(T.tray(2, 5), 'Corks: 2 left of 5'); eq(T.runCounter(2), 'Run 2 of 3');
});
test('messages exist for every no-puzzle state and an old save', () => { for (const k of ['before', 'after', 'missing', 'error']) assert(T.noPuzzle[k].length > 10); assert(T.savedOld.includes('starts fresh')); });
done('text tests');
