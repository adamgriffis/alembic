// Alembic day generator. Built backwards: pick the chemist's cork set first, read the goal off the run with those corks,
// add decoys, then prove nothing smaller works and that the untouched board gives a different answer.
// Pure and seeded by date. Nothing here reads the clock or the disk, so the Griffis Daily Games app can embed it as a module.
const E = require('./engine.js');

function rng(seedStr) {
  let h = 1779033703 ^ seedStr.length;
  for (let i = 0; i < seedStr.length; i++) { h = Math.imul(h ^ seedStr.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pick = (r, a) => a[Math.floor(r() * a.length)];
const shuffle = (r, a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

// The board must fit one phone screen without scrolling, so its shape is capped (the 10-flask Sunday board is the size the layout test uses).
const MAX_COLS = 6, MAX_ROWS = 7;
const FIRST_DAY = '2026-12-17'; // Alembic #1
const dayNumber = date => Math.round((Date.parse(date + 'T12:00:00Z') - Date.parse(FIRST_DAY + 'T12:00:00Z')) / 86400000) + 1;
const weekday = date => new Date(date + 'T12:00:00Z').getUTCDay();

// Weekly ramp (spec "Weekly ramp" table).
const SIZES = [2, 3, 4, 6, 8, 9, 12];
const RAMP = {
  1: { name: 'Mon', terr: [6, 6], drains: 0.6, best: [1, 1], tray: 2, sizes: [2, 3, 4, 6, 8], closed: 0, goal: 'target', decoys: 0 },
  2: { name: 'Tue', terr: [7, 7], drains: 0.6, best: [2, 2], tray: 3, sizes: SIZES, closed: 0, goal: 'target', decoys: 1 },
  3: { name: 'Wed', terr: [7, 8], drains: 0.6, best: [2, 2], tray: 3, sizes: SIZES, closed: 0, goal: 'target', targetDrain: true, decoys: 1 },
  4: { name: 'Thu', terr: [8, 9], drains: 0.6, best: [2, 3], tray: 4, sizes: SIZES, closed: 1, goal: 'target', decoys: 1 },
  5: { name: 'Fri', terr: [9, 9], drains: 0.6, best: [3, 3], tray: 4, sizes: SIZES, closed: 1, goal: 'target', decoys: 1 },
  6: { name: 'Sat', terr: [9, 10], drains: 0.6, best: [3, 3], tray: 4, sizes: SIZES, closed: 1, goal: 'target', decoys: 1 },
  0: { name: 'Sun', terr: [10, 10], drains: 0.6, best: [3, 3], tray: 5, sizes: SIZES, closed: 1, goal: 'order', decoys: 1 },
};
const NAMES = E.NAMES;
const SHAPES = { 2: [[2, 1], [1, 2]], 3: [[3, 1]], 4: [[2, 2], [4, 1]], 6: [[3, 2], [2, 3]], 8: [[4, 2]], 9: [[3, 3]], 12: [[4, 3]] };

// Random tube tree with exactly `n` flasks. Rows are levels down the rack.
function buildTree(r, n, spec) {
  const nodes = {}; let tc = 0, dc = 0;
  const names = shuffle(r, NAMES);
  const newTerrace = () => { const id = 'T' + tc; const s = pick(r, spec.sizes); const [w, d] = pick(r, SHAPES[s]); nodes[id] = { kind: 'terrace', name: names[tc++], w, d, drain: null, spill: ['river'] }; return id; };
  const sub = (budget, depth) => {
    if (budget === 1 || depth >= 6) return newTerrace();
    const asDivider = r() < (depth >= 3 ? 0.2 : 0.6) || depth === 0;
    if (asDivider) {
      const id = 'D' + dc++;
      const b1 = 1 + Math.floor(r() * (budget - 1));
      nodes[id] = { kind: 'divider', out: [] };
      nodes[id].out = [sub(b1, depth + 1), sub(budget - b1, depth + 1)];
      return id;
    }
    const id = newTerrace();
    const child = sub(budget - 1, depth + 1);
    nodes[id].spill = [child];
    if (r() < spec.drains) {
      const t = nodes[id];
      if (t.d < 2) { const opts = Object.entries(SHAPES).flatMap(([k, v]) => spec.sizes.includes(+k) ? v.filter(x => x[1] >= 2) : []); const [w, d] = pick(r, opts); t.w = w; t.d = d; }
      t.drain = child; t.dh = 1 + Math.floor(r() * (t.d - 1));
    }
    return id;
  };
  nodes.S = { kind: 'spring', out: null };
  // the reservoir always feeds a Y-tube first (the "fork")
  const id = 'D' + dc++;
  nodes[id] = { kind: 'divider', out: [] };
  const b1 = 1 + Math.floor(r() * (n - 1));
  nodes[id].out = [sub(b1, 1), sub(n - b1, 1)];
  nodes.S.out = id;
  return { nodes, start: 'S', closed: [] };
}

function sharesOK(board) {
  // keep pre-flood shares at 1/8 or more (spec): depth of halvings on the untouched board
  const { chan } = E.flows(board, new Set(), new Set());
  return Object.values(chan).every(f => f.d <= 8);
}

// Decoys the spec asks for (one at least from Tuesday). Each is read off the finished board, so a day is only kept if it really has one.
//  lowDrainFront  a flask right below the reservoir's fork with a side arm: it looks first in line but only fills to the arm
//  wideLate       a wide flask that gets the most liquid at the start but fills late
//  nearMiss       the second flask to fill is within 35% of the first one's time, so the arithmetic matters
//  trapCork       one cork that looks helpful but makes a rival flask (not the answer, not the goal) fill first
//  targetArm      the goal flask has its own side arm: without a cork on it, it can never fill
function decoys(board, goal, first) {
  const found = [];
  const T = E.terraces(board), size = id => E.size(board.nodes[id]);
  const goalIds = goal.kind === 'target' ? [goal.target] : goal.order;
  const fork = board.nodes[board.nodes.S.out].out;
  if (fork.some(id => board.nodes[id].kind === 'terrace' && board.nodes[id].drain && id !== first && !goalIds.includes(id))) found.push('lowDrainFront');
  const { fill } = E.flows(board, new Set(board.closed || []), new Set());
  const top = Math.max(...T.map(id => (fill[id] ? E.num(fill[id]) : 0)));
  if (T.some(id => id !== first && !goalIds.includes(id) && size(id) >= 8 && fill[id] && E.num(fill[id]) === top)) found.push('wideLate');
  const evs = E.run(board, [], 2).events;
  if (evs.length >= 2 && E.num(evs[1].t) <= 1.35 * E.num(evs[0].t)) found.push('nearMiss');
  if (E.pluggable(board).some(o => { const e = E.run(board, [o.id], 1).events[0]; return e && !e.tie && e.ids[0] !== first && !goalIds.includes(e.ids[0]); })) found.push('trapCork');
  if (goal.kind === 'target' && board.nodes[goal.target].drain) found.push('targetArm');
  return found;
}

function makeDay(dateStr) {
  const dow = weekday(dateStr);
  const spec = RAMP[dow];
  const r = rng('alembic:' + dateStr);
  const reasons = {};
  const no = k => { reasons[k] = (reasons[k] || 0) + 1; };
  for (let attempt = 0; attempt < 300000; attempt++) {
    const n = spec.terr[0] + Math.floor(r() * (spec.terr[1] - spec.terr[0] + 1));
    const board = buildTree(r, n, spec);
    if (E.terraces(board).length !== n) { no('tree too deep for flask count'); continue; }
    if (!sharesOK(board)) { no('share below 1/8'); continue; }
    E.layout(board);
    if (board.cols > MAX_COLS) { no('board too wide for a phone screen'); continue; }
    if (board.rows > MAX_ROWS) { no('board too tall for a phone screen'); continue; }
    const outs = E.outlets(board).map(o => o.id);
    // taps shut at the start (Thu to Sun)
    for (let i = 0; i < spec.closed; i++) { const o = pick(r, outs.filter(x => x.includes('>') && !board.closed.includes(x))); if (o) board.closed.push(o); }
    const free = outs.filter(o => !board.closed.includes(o));
    const best = spec.best[0] + Math.floor(r() * (spec.best[1] - spec.best[0] + 1));
    const P = shuffle(r, free).slice(0, best).sort();
    const maxF = spec.goal === 'order' ? 3 : 1;
    const withP = E.run(board, P, maxF + 1);
    const none = E.run(board, [], maxF + 1);
    if (none.events.length < 2 || none.events[0].tie) { no('untouched board has no clear first fill'); continue; }
    if (withP.events.length < maxF + 1 || withP.events.slice(0, maxF + 1).some(e => e.tie)) { no('chemist corks give a tie or too few fills'); continue; }
    // margins of 10% between consecutive fills
    const gapOK = evs => evs.every((e, i) => i === 0 || E.num(e.t) >= 1.1 * E.num(evs[i - 1].t));
    if (!gapOK(none.events.slice(0, 2))) { no('step 1 margin under 10%'); continue; }
    if (!gapOK(withP.events.slice(0, maxF + 1))) { no('step 2 margin under 10%'); continue; }
    const first = none.events[0].ids[0];
    let goal;
    if (spec.goal === 'target') {
      goal = { kind: 'target', target: withP.events[0].ids[0] };
      if (goal.target === first) { no('target equals step 1 answer'); continue; }
      if (spec.targetDrain && !board.nodes[goal.target].drain) { no('Wednesday target lacks its own side arm'); continue; }
    } else {
      goal = { kind: 'order', order: withP.events.slice(0, 3).map(e => e.ids[0]) };
      const noneOrder = none.events.slice(0, 3).map(e => e.ids[0]);
      if (noneOrder.join() === goal.order.join()) { no('order already happens untouched'); continue; }
    }
    if (E.meetsGoal(board, [], goal)) { no('idle player wins'); continue; }
    const sol = E.solve(board, goal, best);
    if (sol.k !== best) { no('a smaller cork set works'); continue; }
    if (sol.sols.length > 3) { no('more than 3 best cork sets'); continue; }
    const found = decoys(board, goal, first);
    if (found.filter(k => k !== 'targetArm' && k !== 'trapCork').length < spec.decoys) { no('no decoy on the board'); continue; }
    E.layout(board);
    return {
      date: dateStr, number: dayNumber(dateStr), day: spec.name, board, tray: spec.tray, best, temple: P, goal, first,
      solutions: sol.sols, decoys: found, attempts: attempt + 1, rejects: reasons,
    };
  }
  throw new Error('no day for ' + dateStr + ' ' + JSON.stringify(reasons));
}

module.exports = { makeDay, layout: E.layout, decoys, rng, RAMP, FIRST_DAY, dayNumber, weekday };
