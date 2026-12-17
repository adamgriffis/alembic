// Alembic engine: stylised liquid rules (code keeps the neutral words: terrace = flask, drain = side arm, spill = overflow spout, plug = cork, weir = tap). Pure functions, no DOM. Exact fractions, no floats in timing.
// Board: { nodes: { id: node }, start: id }
//   spring:  { kind:'spring', out:id }
//   divider: { kind:'divider', out:[idA,idB] }            water splits equally between open branches
//   terrace: { kind:'terrace', name, w, d, drain:id|null, dh, spill:[id...] }  size = w*d squares
//     dh = drain height in rows (1..d-1). The terrace holds w*dh squares, then all new water leaves by the open drain.
//   'river' is a reserved sink id.
// Outlet ids (pluggable): `${node}>${target}` for divider branches and spillways, `${node}.drain` for drains.
(function (root) {
  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
  const F = (n, d = 1) => { if (d < 0) { n = -n; d = -d; } const g = gcd(n, d); return { n: n / g, d: d / g }; };
  const add = (a, b) => F(a.n * b.d + b.n * a.d, a.d * b.d);
  const sub = (a, b) => F(a.n * b.d - b.n * a.d, a.d * b.d);
  const mul = (a, b) => F(a.n * b.n, a.d * b.d);
  const div = (a, b) => F(a.n * b.d, a.d * b.n);
  const cmp = (a, b) => a.n * b.d - b.n * a.d;
  const num = a => a.n / a.d;

  // Flask names: twelve Greek letters. The generator deals them in a seeded order; result lines read them from state.
  const NAMES = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta', 'Theta', 'Iota', 'Kappa', 'Lambda', 'Sigma'];
  const size = t => t.w * t.d;
  const drainVol = t => t.w * (t.dh || 0);
  const terraces = board => Object.keys(board.nodes).filter(id => board.nodes[id].kind === 'terrace');

  // All outlets a player could plug (in a stable order).
  function outlets(board) {
    const list = [];
    for (const id of Object.keys(board.nodes)) {
      const n = board.nodes[id];
      if (n.kind === 'divider') n.out.forEach(t => list.push({ id: `${id}>${t}`, from: id, to: t, type: 'branch' }));
      if (n.kind === 'terrace') {
        if (n.drain) list.push({ id: `${id}.drain`, from: id, to: n.drain, type: 'drain' });
        n.spill.forEach(t => list.push({ id: `${id}>${t}`, from: id, to: t, type: 'spill' }));
      }
    }
    return list;
  }

  // Instantaneous flow given which terraces are flooded. Returns fill rates per terrace and flow per outlet.
  function flows(board, closed, flooded, atDrain = new Set()) {
    const fill = {}, chan = {};
    const put = (k, r) => { chan[k] = chan[k] ? add(chan[k], r) : r; };
    const route = (id, r, depth) => {
      if (id === 'river' || depth > 64) return;
      const n = board.nodes[id];
      if (n.kind === 'spring') { const k = `${id}>${n.out}`; put(k, r); route(n.out, r, depth + 1); return; }
      if (n.kind === 'divider') {
        const open = n.out.filter(t => !closed.has(`${id}>${t}`));
        if (!open.length) return; // water backs up and is lost
        const share = div(r, F(open.length));
        open.forEach(t => { put(`${id}>${t}`, share); route(t, share, depth + 1); });
        return;
      }
      // terrace
      if (n.drain && !closed.has(`${id}.drain`) && atDrain.has(id)) { put(`${id}.drain`, r); route(n.drain, r, depth + 1); return; }
      if (!flooded.has(id)) { fill[id] = fill[id] ? add(fill[id], r) : r; return; }
      const open = n.spill.filter(t => !closed.has(`${id}>${t}`));
      if (!open.length) return; // over the bank to the river
      const share = div(r, F(open.length));
      open.forEach(t => { put(`${id}>${t}`, share); route(t, share, depth + 1); });
    };
    route(board.start, F(1), 0);
    return { fill, chan };
  }

  // Event-driven run. Returns flood events in order and piecewise segments for the animation.
  // maxFloods: stop after this many floods (1 for the usual goal, 3 for Sunday).
  function run(board, plugs = [], maxFloods = 1) {
    const closed = new Set([...(board.closed || []), ...plugs]);
    const flooded = new Set(), atDrain = new Set(), vol = {}, events = [], segments = [];
    for (const id of terraces(board)) vol[id] = F(0);
    let t = F(0);
    const openDrain = id => board.nodes[id].drain && !closed.has(`${id}.drain`);
    const goal = id => (openDrain(id) && !atDrain.has(id)) ? F(drainVol(board.nodes[id])) : F(size(board.nodes[id]));
    for (let guard = 0; guard < 100 && events.length < maxFloods; guard++) {
      const { fill, chan } = flows(board, closed, flooded, atDrain);
      let best = null, who = [];
      for (const id of Object.keys(fill)) {
        const left = sub(goal(id), vol[id]);
        const dt = div(left, fill[id]);
        const c = best ? cmp(dt, best) : -1;
        if (c < 0) { best = dt; who = [id]; } else if (c === 0) who.push(id);
      }
      if (!best) break; // no terrace is filling: nothing more will flood
      segments.push({ t0: t, t1: add(t, best), fill, chan, vol0: { ...vol } });
      for (const id of Object.keys(fill)) vol[id] = add(vol[id], mul(fill[id], best));
      t = add(t, best);
      who.sort();
      const fl = [];
      for (const id of who) {
        if (openDrain(id) && !atDrain.has(id)) { atDrain.add(id); vol[id] = F(drainVol(board.nodes[id])); }
        else { flooded.add(id); vol[id] = F(size(board.nodes[id])); fl.push(id); }
      }
      if (fl.length) events.push({ t, ids: fl, tie: fl.length > 1 });
      segments[segments.length - 1].reached = who;
    }
    return { events, segments, closed: [...closed] };
  }

  // Order of floods as a flat list; a tie inside the first `n` makes the goal fail.
  function floodOrder(result) { return result.events.flatMap(e => e.ids); }

  // Goal checks. goal = { kind:'target', target } | { kind:'order', order:[a,b,c] }
  function meetsGoal(board, plugs, goal) {
    if (goal.kind === 'target') {
      const r = run(board, plugs, 1);
      const e = r.events[0];
      return !!e && !e.tie && e.ids[0] === goal.target;
    }
    const r = run(board, plugs, goal.order.length);
    let i = 0;
    for (const e of r.events) {
      if (e.tie) return false;
      if (e.ids[0] !== goal.order[i++]) return false;
      if (i === goal.order.length) return true;
    }
    return false;
  }

  // Level of each terrace (0..1) and channel flows at time tt (a float, for drawing only).
  function stateAt(board, result, tt) {
    const segs = result.segments;
    const lvl = {};
    for (const id of terraces(board)) lvl[id] = 0;
    let seg = segs[0];
    for (const s of segs) { if (tt >= num(s.t0)) seg = s; }
    if (!seg) return { lvl, chan: {} };
    const dt = Math.min(tt, num(seg.t1)) - num(seg.t0);
    for (const id of terraces(board)) {
      const v = num(seg.vol0[id]) + (seg.fill[id] ? num(seg.fill[id]) * Math.max(0, dt) : 0);
      lvl[id] = Math.min(1, v / size(board.nodes[id]));
    }
    // terraces flooded before this segment stay full
    for (const e of result.events) if (num(e.t) <= num(seg.t0) || (tt >= num(e.t))) e.ids.forEach(id => { lvl[id] = 1; });
    return { lvl, chan: seg.chan };
  }

  // Every plug set of size k (combinations of outlet ids).
  function* combos(arr, k, start = 0, acc = []) {
    if (acc.length === k) { yield acc.slice(); return; }
    for (let i = start; i < arr.length; i++) { acc.push(arr[i]); yield* combos(arr, k, i + 1, acc); acc.pop(); }
  }

  // Fewest plugs that meet the goal, and every set of that size. Searches up to maxK.
  function solve(board, goal, maxK) {
    const ids = outlets(board).map(o => o.id).filter(id => !(board.closed || []).includes(id));
    for (let k = 0; k <= maxK; k++) {
      const sols = [];
      for (const c of combos(ids, k)) if (meetsGoal(board, c, goal)) sols.push(c);
      if (sols.length) return { k, sols };
    }
    return { k: null, sols: [] };
  }

  // Grid layout: x from leaf order, y from depth. Sets board.pos, cols and rows. Used for the daily boards and the practice boards.
  function layout(board) {
    let leaf = 0;
    const pos = {};
    const walk = (id, depth) => {
      if (id === 'river') return null;
      const n = board.nodes[id];
      const kids = n.kind === 'spring' ? [n.out] : n.kind === 'divider' ? n.out : [...new Set([...(n.drain ? [n.drain] : []), ...n.spill.filter(t => t !== 'river')])];
      const xs = kids.map(k => walk(k, depth + 1)).filter(x => x !== null);
      const x = xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : leaf++;
      pos[id] = { x, y: depth };
      return x;
    };
    walk(board.start, 0);
    board.pos = pos;
    board.cols = leaf; board.rows = Math.max(...Object.values(pos).map(p => p.y)) + 1;
  }

  // The outlets a player may cork: every outlet except the ones shut at the start. Corks are placed on these and nowhere else.
  function pluggable(board) { const shut = new Set(board.closed || []); return outlets(board).filter(o => !shut.has(o.id)); }

  // Flow on every tube before any flask has filled, for a given cork set. It is the first segment of run(), so a label on screen is a number the run uses.
  function preview(board, plugs = []) { return flows(board, new Set([...(board.closed || []), ...plugs]), new Set()).chan; }

  // Share of the spring as text: 1, ½, ¼, ⅛, 1/16 ...
  function shareText(fr) {
    const map = { '1/1': '1', '1/2': '½', '1/4': '¼', '1/8': '⅛', '3/4': '¾', '3/8': '⅜' };
    return map[`${fr.n}/${fr.d}`] || `${fr.n}/${fr.d}`;
  }

  // Scoring (spec): out of 100. Step 1 is worth GUESS. Step 2 is worth SOLVE, minus EXTRA per cork over the chemist's best and
  // FAILED per failed run, never below FLOOR once solved, and 0 if unsolved. Every line of text that names a number reads it from here.
  const SCORE = { guess: 30, solve: 70, extra: 10, failed: 15, floor: 20, runs: 3 };
  SCORE.total = SCORE.guess + SCORE.solve;
  function score({ guessRight, solved, plugs, best, failedRuns }) {
    const s1 = guessRight ? SCORE.guess : 0;
    let s2 = 0;
    if (solved) s2 = Math.max(SCORE.floor, SCORE.solve - SCORE.extra * Math.max(0, plugs - best) - SCORE.failed * failedRuns);
    return { s1, s2, total: s1 + s2 };
  }

  const api = { NAMES, layout, pluggable, preview, drainVol, F, add, sub, mul, div, cmp, num, size, terraces, outlets, flows, run, floodOrder, meetsGoal, stateAt, solve, combos, shareText, score, SCORE };
  if (typeof module !== 'undefined') module.exports = api; else root.AlembicEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
