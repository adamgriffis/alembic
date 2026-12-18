// Board layout checks on the geometry src/layout.js returns, at the board box each screen size gives (measured in the
// browser at 1366x768, 1440x900, 1920x1080, phone landscape 812x375 and phone portrait 375x812 in step 2).
// The fast suite checks every sixth day and the boards that once crowded; `npm run test:slow` checks every day (ALL=1).
const { test, done, assert, days } = require('./lib.js');
const E = require('../src/engine.js'), Lay = require('../src/layout.js');
const BOXES = [['1366x768', 862, 700], ['1440x900', 862, 832], ['1920x1080', 1182, 1012], ['phone landscape', 488, 361], ['phone portrait', 347, 433]];
const NAMED = ['2026-12-17', '2026-12-21', '2027-10-17'];
const D = days(), pick = process.env.ALL ? D : D.filter((d, i) => i % 6 === 0 || NAMED.includes(d.date));
const hit = (a, b) => a.x1 < b.x2 - 0.5 && b.x1 < a.x2 - 0.5 && a.y1 < b.y2 - 0.5 && b.y1 < a.y2 - 0.5;
const R = (cx, cy, w, h) => ({ x1: cx - w / 2, x2: cx + w / 2, y1: cy - h / 2, y2: cy + h / 2 });
const inside = (r, v) => r.x1 >= v.x - 0.5 && r.x2 <= v.x + v.w + 0.5 && r.y1 >= v.y - 0.5 && r.y2 <= v.y + v.h + 0.5;
const marks = d => new Set(d.goal.kind === 'target' ? [d.goal.target] : d.goal.order);

for (const [name, w, h] of BOXES) {
  const worst = { px: 1e9 };
  test(`layout at ${name}: cork spots at least 20 px apart, labels readable, nothing overlaps (${pick.length} days)`, () => {
    for (const d of pick) {
      const L = Lay.layout(d.board, { w, h }, { marks: marks(d) }), v = L.view, s = Math.min(w / v.w, h / v.h);
      const open = E.pluggable(d.board).map(o => o.id);
      for (const id of open) assert(L.spots[id], `${d.date} ${id} has no cork spot`);
      let min = 1e9; for (let i = 0; i < open.length; i++) for (let j = i + 1; j < open.length; j++) min = Math.min(min, Math.hypot(L.spots[open[i]].x - L.spots[open[j]].x, L.spots[open[i]].y - L.spots[open[j]].y) * s);
      if (min < worst.px) Object.assign(worst, { px: min, date: d.date });
      assert(min >= 20, `${d.date} at ${name}: two cork spots are ${min.toFixed(1)} px apart`);
      assert(L.fu * s >= Lay.FONT_PX - 0.05, `${d.date} at ${name}: labels are ${(L.fu * s).toFixed(1)} px`);
      const labels = [...Object.entries(L.plaqueR).map(([id, p]) => ({ k: 'plaque ' + id, r: p.r })), ...Object.entries(L.dtags).map(([id, t]) => ({ k: 'arm number ' + id, r: R(t.x, t.y, t.w, t.h) }))];
      const way = E.solve(d.board, d.goal, d.best).sols[0], flowing = ids => Object.keys(ids).filter(k => ids[k].n && !k.startsWith('S>'));
      for (const plugs of [[], way]) { const sh = Lay.placeShares(L, flowing(E.preview(d.board, plugs))); for (const id of Object.keys(sh)) labels.push({ k: 'flow label ' + id, r: R(sh[id].x, sh[id].y, sh[id].w, sh[id].h), set: plugs.length }); }
      for (let i = 0; i < labels.length; i++) {
        assert(inside(labels[i].r, v), `${d.date} at ${name}: ${labels[i].k} leaves the board`);
        for (let j = i + 1; j < labels.length; j++) if (labels[i].set === undefined || labels[j].set === undefined || labels[i].set === labels[j].set) assert(!hit(labels[i].r, labels[j].r), `${d.date} at ${name}: ${labels[i].k} overlaps ${labels[j].k}`);
      }
    }
    if (process.env.SHOWHITS) console.log(name, 'closest cork spots', worst.px.toFixed(1), 'px on', worst.date);
  });
}
test('every tube has a path from its outlet to its target, and the flasks keep their own squares', () => {
  for (const d of pick.slice(0, 20)) {
    const L = Lay.layout(d.board, { w: 862, h: 700 }, {});
    for (const o of E.outlets(d.board)) assert(L.paths[o.id] && L.paths[o.id].length >= 2, o.id);
    for (const id of E.terraces(d.board)) { const b = L.G[id].box, t = d.board.nodes[id]; assert(Math.abs(b.w - t.w * L.sq) < 0.01 && Math.abs(b.h - t.d * L.sq) < 0.01, id); }
  }
});
// The side arm number belongs at its arm: the rules say "the number at the arm". It may step aside for the arm's own
// cork spot and the plaques, but never slide along the tube away from the flask.
test('side arm numbers sit beside their arms', () => {
  let n = 0, near = 0;
  for (const [name, w, h] of BOXES) for (const d of pick) {
    const L = Lay.layout(d.board, { w, h }, { marks: marks(d) });
    for (const id of Object.keys(L.dtags)) {
      const t = L.dtags[id], o = L.outs.find(q => q.id === `${id}.drain`), s = L.startOf(o);
      const gap = Math.hypot(Math.max(0, Math.abs(t.x - s.x) - t.w / 2), Math.max(0, Math.abs(t.y - s.y) - t.h / 2)) / L.fu;
      assert(gap <= 4.5, `${d.date} at ${name}: the number of ${id}'s side arm is ${gap.toFixed(1)} font heights from the arm`);
      n++; if (gap <= 2.5) near++;
    }
  }
  // Crowded phone boards may push a few out; the old search put three in four more than 2.5 font heights down the tube.
  assert(n > 0 && near / n >= 0.95, `only ${near} of ${n} side arm numbers are within 2.5 font heights of their arm`);
});
done('layout tests');
