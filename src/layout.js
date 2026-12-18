// Alembic board layout: pure geometry, no DOM. The page draws what this returns; the tests measure it.
// Given a board and the size of the box it must fit (in screen pixels), it picks the square size, the column pitch and the
// spacing that make the board as large as possible, keeps every label at a readable size on screen, and spreads the cork
// spots along their own tubes so that no two spots sit closer than a finger can tell apart.
// Units are SVG user units; `scale` is screen pixels per unit once the SVG is fitted into the box.
(function (root) {
  const E = typeof require !== 'undefined' && typeof module !== 'undefined' ? require('./engine.js') : root.AlembicEngine;

  const FONT_PX = 11;          // smallest on-screen size of any board label
  const FONT_MIN = 12;         // label size in units when the board is large...
  const FONT_MAX_PX = 15;      // ...but never more than this on screen
  const SPOT_PX = 23;          // the cork spot spacing we aim for, in screen pixels
  const RING_PX = 9;           // drawn radius of a cork spot ring
  const CHAR = 0.62;           // width of one character in em (bold sans, with room for the fallback font)

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const fontFor = s => clamp(Math.max(FONT_PX / s, Math.min(FONT_MIN, FONT_MAX_PX / s)), 4, 60); // label size in units for a scale
  const hit = (a, b) => a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2;
  const rect = (cx, cy, w, h) => ({ x1: cx - w / 2, x2: cx + w / 2, y1: cy - h / 2, y2: cy + h / 2 });
  const grow = (r, m) => ({ x1: r.x1 - m, x2: r.x2 + m, y1: r.y1 - m, y2: r.y2 + m });

  // points along a polyline, every `step` units, with the distance from its start
  function walk(pts, step) {
    const out = []; let t = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], len = Math.hypot(b.x - a.x, b.y - a.y);
      for (let u = (out.length ? step - ((t) % step) : 0); u <= len; u += step) out.push({ x: a.x + (b.x - a.x) * u / len, y: a.y + (b.y - a.y) * u / len, t: t + u, seg: i - 1, dir: Math.abs(b.x - a.x) > Math.abs(b.y - a.y) ? 'h' : 'v' });
      t += len;
    }
    return out;
  }
  function segDist(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    const u = l2 ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / l2, 0, 1) : 0;
    return Math.hypot(p.x - a.x - u * dx, p.y - a.y - u * dy);
  }
  const pathDist = (p, pts) => { let m = 1e9; for (let i = 1; i < pts.length; i++) m = Math.min(m, segDist(p, pts[i - 1], pts[i])); return m; };
  const dStr = pts => pts.map((p, i) => (i ? 'L' : 'M') + p.x.toFixed(1) + ',' + p.y.toFixed(1)).join(' ');
  const simplify = pts => pts.filter((p, i) => i === 0 || Math.abs(p.x - pts[i - 1].x) > 0.01 || Math.abs(p.y - pts[i - 1].y) > 0.01);

  // ---- one layout for fixed sizes ----
  function build(board, sq, cw, fu, opts) {
    const nodes = board.nodes, pos = board.pos, terr = E.terraces(board), marks = opts.marks || new Set();
    const ph = Math.round(fu * 1.7), br = fu * 0.78, pad = fu * 0.55;
    const X = x => x * cw;
    // plaque sizes (the page passes a measure of the real font; the estimate is the floor)
    const tw = (str, f) => Math.max(str.length * CHAR * f, opts.textW ? opts.textW(str, f) : 0);
    const plq = {};
    for (const id of terr) {
      const t = nodes[id], nw = tw(t.name, fu), w = nw + pad * 2 + br * 2 + 2;
      plq[id] = { w, nameDx: -(br * 2 + 2) / 2, badgeDx: w / 2 - br - 2, mark: 0 };
    }
    // rows
    const kind = [], depth = [];
    for (const id of Object.keys(pos)) {
      const r = pos[id].y, k = nodes[id].kind;
      kind[r] = kind[r] === 'terrace' || k === 'terrace' ? 'terrace' : kind[r] === 'spring' || k === 'spring' ? 'spring' : 'divider';
      if (k === 'terrace') depth[r] = Math.max(depth[r] || 0, nodes[id].d * sq);
    }
    // plaques: above their flask, at the lowest height and the smallest sideways shift that keeps clear of the plaques beside
    // them. Heights are measured up from the shelf, so rows can be sized afterwards.
    const level = {}, plqAt = {}, rowUp = [];
    const PLACES = [[0, 0], [0, -0.2], [0, 0.2], [1, 0], [1, -0.2], [1, 0.2], [0, -0.4], [0, 0.4], [2, 0], [1, -0.4], [1, 0.4], [2, -0.2], [2, 0.2], [3, 0], [2, -0.4], [2, 0.4], [4, 0]];
    for (let r = 0; r < board.rows; r++) {
      const ids = terr.filter(id => pos[id].y === r).sort((a, b) => pos[a].x - pos[b].x), placed = [];
      let up = (depth[r] || 0) + 6;
      for (const id of ids) {
        const p = plq[id], c = X(pos[id].x), d = nodes[id].d * sq;
        let got = null;
        for (const [lv, f] of PLACES) {
          const lo = d + 6 + lv * (ph + 4), dx = f * Math.min(p.w, nodes[id].w * sq + fu);
          const rr = { x1: c + dx - p.w / 2 - p.mark - fu * 0.25, x2: c + dx + p.w / 2 + fu * 0.25, y1: lo - 2, y2: lo + ph + 2 };
          if (!placed.some(q => hit(q, rr))) { got = { lv, dx, lo, rr }; break; }
        }
        if (!got) { const lo = d + 6 + 5 * (ph + 4); got = { lv: 5, dx: 0, lo, rr: { x1: c - p.w / 2, x2: c + p.w / 2, y1: lo, y2: lo + ph } }; }
        placed.push(got.rr); level[id] = got.lv; plqAt[id] = got; up = Math.max(up, got.lo + ph + 2);
      }
      rowUp[r] = up;
    }
    const YH = Math.max(30, sq * 1.6), LEG = opts.leg, SHELF = Math.max(8, sq * 0.45), GAP = Math.max(10, fu * 0.7);
    const CARBOY = Math.max(64, sq * 3.4);
    let y = 0; const top = [], ground = [], ytop = {};
    for (let r = 0; r < board.rows; r++) {
      top[r] = y;
      if (kind[r] === 'spring') { ground[r] = y + CARBOY * 0.69; y += CARBOY + 4; }
      else if (kind[r] === 'divider') { ground[r] = y + YH + 4; y += YH + 4 + GAP; }
      else { ground[r] = y + rowUp[r]; y += rowUp[r] + SHELF + GAP; }
    }
    const troughY = y + 4, TH = Math.max(18, sq * 1.1);
    // node geometry
    const G = {};
    for (const id of Object.keys(nodes)) {
      const n = nodes[id], p = pos[id], cx = X(p.x), g = ground[p.y];
      if (n.kind === 'spring') G[id] = { x: cx, out: { x: cx, y: g - 2 }, img: { x: cx - CARBOY * 0.31, y: g - CARBOY * 0.69, w: CARBOY * 0.611, h: CARBOY } };
      else if (n.kind === 'divider') { const yt = g - YH - (kind[p.y] === 'terrace' ? 2 : 0); G[id] = { x: cx, yt, yj: yt + YH * 0.36, yl: yt + YH }; }
      else { const w = n.w * sq, h = n.d * sq; G[id] = { x: cx, box: { x: cx - w / 2, y: g - h, w, h } }; }
    }
    // outlets: start point, side and the incoming slot on the target
    const outs = E.outlets(board).concat([{ id: `S>${nodes.S.out}`, from: 'S', to: nodes.S.out, type: 'source' }]);
    const side = {}; // drain on the left, spout on the right, unless the flask is on the board's left edge and it is better flipped
    for (const id of terr) side[id] = { drain: -1, spill: 1 };
    const startOf = o => {
      const n = nodes[o.from], g = G[o.from];
      if (n.kind === 'spring') return { x: g.out.x, y: g.out.y };
      if (n.kind === 'divider') { const i = n.out.indexOf(o.to); return { x: g.x, y: g.yj, leg: i ? 1 : -1 }; }
      const b = g.box, s = o.type === 'drain' ? side[o.from].drain : side[o.from].spill, ex = s < 0 ? b.x : b.x + b.w;
      return o.type === 'drain' ? { x: ex, y: b.y + b.h - n.dh * sq, side: s } : { x: ex, y: b.y + 3, side: s };
    };
    // incoming slots, spread over the target's top so two tubes never share a line
    const into = {};
    for (const o of outs) if (o.to !== 'river') (into[o.to] = into[o.to] || []).push(o);
    const slot = {};
    for (const t of Object.keys(into)) {
      const list = into[t].sort((a, b) => { const sa = startOf(a), sb = startOf(b); return (sa.x + (sa.side || sa.leg || 0) * 30) - (sb.x + (sb.side || sb.leg || 0) * 30); });
      const n = nodes[t], g = G[t];
      list.forEach((o, i) => {
        const k = list.length, f = k === 1 ? 0 : i / (k - 1) - 0.5;
        if (n.kind === 'terrace') slot[o.id] = { x: g.x + f * Math.min(g.box.w - 10, 22 * (k - 1)), y: g.box.y - 5 };
        else slot[o.id] = { x: g.x + f * 10, y: g.yt };
      });
    }
    // paths
    const STUB = Math.max(12, sq * 0.6), paths = {};
    const lanes = {}; // horizontal runs above each target row, so two runs never share a line
    const laneY = (o, a, x1, x2) => {
      const key = Math.round(a.y); const L = lanes[key] = lanes[key] || [];
      for (let k = 0; ; k++) { const yk = a.y - 9 - k * 6; if (!L.some(q => q.k === k && q.x1 < x2 + 4 && x1 < q.x2 + 4)) { L.push({ k, x1, x2 }); return yk; } }
    };
    for (const o of outs) {
      const s = startOf(o), n = nodes[o.from];
      let pts;
      if (n.kind === 'divider') {
        const lx = s.x + s.leg * LEG, ly = G[o.from].yl;
        if (o.to === 'river') pts = [s, { x: lx, y: ly }, { x: lx, y: troughY + 2 }];
        else { const a = slot[o.id], my = laneY(o, a, Math.min(lx, a.x), Math.max(lx, a.x)); pts = [s, { x: lx, y: ly }, { x: lx, y: my }, { x: a.x, y: my }, a]; }
      } else if (n.kind === 'spring') {
        const a = slot[o.id], my = Math.max(s.y + 4, a.y - 10); pts = [s, { x: s.x, y: my }, { x: a.x, y: my }, a];
      } else {
        const ex = s.x + s.side * STUB;
        if (o.to === 'river') pts = [s, { x: ex, y: s.y }, { x: ex, y: troughY + 2 }];
        else { const a = slot[o.id], my = laneY(o, a, Math.min(ex, a.x), Math.max(ex, a.x)); pts = [s, { x: ex, y: s.y }, { x: ex, y: my }, { x: a.x, y: my }, a]; }
      }
      paths[o.id] = simplify(pts);
    }
    const plqPos = {}; for (const id of terr) { const q = plqAt[id]; plqPos[id] = { cx: X(pos[id].x) + q.dx, cy: ground[pos[id].y] - q.lo - ph / 2 }; }
    return { sq, cw, fu, ph, br, pad, plq, plqPos, level, kind, top, ground, G, outs, paths, troughY, TH, CARBOY, YH, LEG, SHELF, startOf, slot, tw };
  }

  // the stretch of an outlet's tube where its cork may sit, as candidate points (only its own part of the tube)
  function spotCandidates(L, o) {
    const pts = L.paths[o.id], n = (typeof L.board !== 'undefined' ? L.board : null);
    const all = walk(pts, 2);
    const len = all.length ? all[all.length - 1].t : 0;
    let t0, t1, pref;
    if (o.from && L.nodeKind[o.from] === 'divider') { const leg = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y); t0 = leg * 0.55; t1 = leg + Math.min(len - leg, 60) - 6; pref = leg; }
    else { const stub = Math.abs(pts[1].x - pts[0].x); t0 = 4; t1 = stub + Math.min(len - stub, o.to === 'river' ? 90 : 60) - 8; pref = Math.min(stub * 0.55, 8); }
    return { pref, list: all.filter(p => p.t >= t0 && p.t <= Math.max(t0, t1)) };
  }

  // ---- full layout with spots and labels, for one choice of sizes ----
  function solve(board, sq, cw, fu, box, opts) {
    const L = build(board, sq, cw, fu, opts);
    L.nodeKind = {}; for (const id of Object.keys(board.nodes)) L.nodeKind[id] = board.nodes[id].kind;
    const nodes = board.nodes, terr = E.terraces(board);
    const shut = new Set(board.closed || []);
    // obstacles every spot must stay clear of: flask bodies, plaques
    const flaskR = terr.map(id => { const b = L.G[id].box; return { x1: b.x - 3, x2: b.x + b.w + 3, y1: b.y - 6, y2: b.y + b.h + 2 }; });
    const plaqueR = {};
    for (const id of terr) {
      const p = L.plq[id], { cx, cy } = L.plqPos[id];
      plaqueR[id] = { cx, cy, r: { x1: cx - p.w / 2 - p.mark, x2: cx + p.w / 2, y1: cy - L.ph / 2 - 1, y2: cy + L.ph / 2 + 1 } };
    }
    const spotOuts = L.outs.filter(o => o.type !== 'source');
    const cand = {};
    for (const o of spotOuts) {
      const c = spotCandidates(L, o), others = spotOuts.filter(q => q.id !== o.id && !(q.from === o.from && nodes[o.from].kind === 'divider' && false));
      c.list = c.list.filter(p => {
        if (flaskR.some(r => p.x > r.x1 && p.x < r.x2 && p.y > r.y1 && p.y < r.y2)) return false;
        if (terr.some(id => { const r = plaqueR[id].r; return p.x > r.x1 - 4 && p.x < r.x2 + 4 && p.y > r.y1 - 4 && p.y < r.y2 + 4; })) return false;
        for (const q of L.outs) if (q.id !== o.id && pathDist(p, L.paths[q.id]) < 7) return false;
        return true;
      });
      if (!c.list.length) { const s = walk(L.paths[o.id], 2); c.list = s.slice(0, Math.max(1, Math.min(s.length, 6))); }
      cand[o.id] = c;
    }
    // coordinate ascent: each spot moves along its own tube to get away from its nearest neighbour, but stays near the outlet when it can
    const ids = spotOuts.map(o => o.id), at = {}, weight = (a, b) => (shut.has(a) || shut.has(b) ? 1.8 : 1);
    for (const id of ids) { const c = cand[id]; let best = c.list[0]; for (const p of c.list) if (Math.abs(p.t - c.pref) < Math.abs(best.t - c.pref)) best = p; at[id] = best; }
    const scaleOf = (W, H) => Math.min(box.w / W, box.h / H);
    const want = SPOT_PX / Math.max(0.05, opts.scaleGuess || 1);
    const near = (id, p) => { let m = 1e9; for (const j of ids) if (j !== id) m = Math.min(m, Math.hypot(at[j].x - p.x, at[j].y - p.y) * weight(id, j)); return m; };
    for (let sweep = 0; sweep < 12; sweep++) {
      let moved = false;
      for (const id of ids) {
        const c = cand[id]; let best = at[id], bv = Math.min(near(id, best), want) - 0.02 * Math.abs(best.t - c.pref);
        for (const p of c.list) { const v = Math.min(near(id, p), want) - 0.02 * Math.abs(p.t - c.pref); if (v > bv + 1e-6) { bv = v; best = p; } }
        if (best !== at[id]) { at[id] = best; moved = true; }
      }
      if (!moved) break;
    }
    const spots = {}; for (const id of ids) spots[id] = { x: at[id].x, y: at[id].y, t: at[id].t, dir: at[id].dir, shut: shut.has(id) };
    // the outline of everything, for the viewBox
    let x1 = 1e9, x2 = -1e9, y1 = 1e9, y2 = -1e9;
    const add = r => { x1 = Math.min(x1, r.x1); x2 = Math.max(x2, r.x2); y1 = Math.min(y1, r.y1); y2 = Math.max(y2, r.y2); };
    const sp = L.G.S.img; add({ x1: sp.x, x2: sp.x + sp.w, y1: sp.y, y2: sp.y + sp.h });
    for (const id of terr) { add(flaskR[terr.indexOf(id)]); add(plaqueR[id].r); }
    for (const id of Object.keys(L.paths)) for (const p of L.paths[id]) add({ x1: p.x - 8, x2: p.x + 8, y1: p.y, y2: p.y });
    // labels: side arm numbers, then the flow labels, each at the first free place near its tube
    const ringU = RING_PX / Math.max(0.05, opts.scaleGuess || 1);
    const taken = [...terr.map(id => plaqueR[id].r), ...flaskR.map(r => grow(r, -1))];
    const spotR = ids.map(id => rect(spots[id].x, spots[id].y, ringU * 2 + 2, ringU * 2 + 2));
    const dtags = {};
    const tagW = s => L.tw(s, L.fu) + L.fu * 0.9, tagH = L.fu * 1.45;
    for (const id of terr) {
      const n = nodes[id]; if (!n.drain) continue;
      const o = L.outs.find(q => q.id === `${id}.drain`), s = L.startOf(o), txt = String(E.drainVol(n)), w = tagW(txt);
      let best = null;
      // the first free place, nearest the arm first (a break inside the inner loop alone let later, farther places win)
      for (const dy of [0, -1, 1, -2, 2, -3, 3, -4, 4]) {
        for (const dx of [0, 1, 2, 3]) {
          const cx = s.x + s.side * (w / 2 + 4 + dx * L.fu * 0.8), cy = s.y + dy * tagH * 0.75, r = rect(cx, cy, w, tagH);
          if (!taken.some(t => hit(r, t)) && !spotR.some(t => hit(r, t))) { best = { cx, cy, w, r }; break; }
        }
        if (best) break;
      }
      if (!best) { const cx = s.x + s.side * (w / 2 + 4); best = { cx, cy: s.y, w, r: rect(cx, s.y, w, tagH), clash: true }; }
      dtags[id] = { x: best.cx, y: best.cy, w, h: tagH, text: txt, clash: !!best.clash };
      taken.push(grow(best.r, 1)); add(best.r);
    }
    L.taken = taken; L.spotR = spotR;
    // marks (the target tag, the order number) sit left of the plaque
    const markAt = {};
    // no room is kept for them (that would give the target away in step 1): each takes the first free place beside its plaque
    const mw = L.fu * 2.5, mh = L.fu * 1.5;
    for (const id of terr) {
      const p = plaqueR[id], q = L.plq[id], cands = [[p.cx - q.w / 2 - mw / 2 - 2, p.cy], [p.cx + q.w / 2 + mw / 2 + 2, p.cy], [p.cx - q.w / 2 + mw / 2, p.cy - L.ph / 2 - mh / 2 - 1], [p.cx + q.w / 2 - mw / 2, p.cy - L.ph / 2 - mh / 2 - 1], [p.cx - q.w / 2 - mw / 2 - 2, p.cy - L.ph * 0.8]];
      let got = cands[0];
      for (const c of cands) { const r = rect(c[0], c[1], mw, mh); if (r.x1 >= x1 && r.x2 <= x2 && r.y1 >= y1 && !taken.some(t => hit(r, t)) && !spotR.some(t => hit(r, t))) { got = c; break; } }
      markAt[id] = { x: got[0], y: got[1] };
    }
    const M = 6; x1 -= M; x2 += M; y1 -= M;
    const troughR = { x1, x2, y1: L.troughY, y2: L.troughY + L.TH }; add(troughR); y2 += 2;
    const W = x2 - x1, H = y2 - y1, scale = scaleOf(W, H);
    // spacing between cork spots, in units and on screen
    let minD = 1e9, pair = null;
    const hits = ids.filter(id => !shut.has(id));
    for (let i = 0; i < hits.length; i++) for (let j = i + 1; j < hits.length; j++) { const d = Math.hypot(spots[hits[i]].x - spots[hits[j]].x, spots[hits[i]].y - spots[hits[j]].y); if (d < minD) { minD = d; pair = [hits[i], hits[j]]; } }
    return { ...L, board, view: { x: x1, y: y1, w: W, h: H }, scale, spots, dtags, plaqueR, markAt, minSpot: minD, minSpotPx: minD * scale, pair, ringU, clashes: Object.values(dtags).filter(d => d.clash).length };
  }

  // Flow labels for the tubes that carry liquid now: each at the first free place near its tube, clear of plaques, numbers,
  // flasks, cork spots and the other labels. Results are cached per set of tubes.
  function placeShares(L, ids) {
    const key = ids.slice().sort().join('|'); L.shareCache = L.shareCache || {};
    if (L.shareCache[key]) return L.shareCache[key];
    const out = {}, lw = L.fu * 2.3, lh = L.fu * 1.6, taken = L.taken.slice(), nodes = L.board.nodes;
    const inView = r => r.x1 >= L.view.x && r.x2 <= L.view.x + L.view.w && r.y1 >= L.view.y && r.y2 <= L.view.y + L.view.h;
    for (const id of ids.slice().sort()) {
      const o = L.outs.find(q => q.id === id); if (!o || o.type === 'source') continue;
      const pts = L.paths[id], c = walk(pts, 3);
      const pref = nodes[o.from].kind === 'divider' ? Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) + 12 : Math.abs(pts[1].x - pts[0].x) + 14;
      const order = c.slice().sort((a, b) => Math.abs(a.t - pref) - Math.abs(b.t - pref));
      let best = null;
      const free = r => inView(r) && !taken.some(t => hit(r, t)) && !L.spotR.some(t => hit(r, t));
      for (const far of [0, 0.7, 1.4]) {
        for (const p of order) {
          const g = 3 + far * lw, offs = p.dir === 'v' ? [[lw / 2 + g, 0], [-lw / 2 - g, 0]] : [[0, -lh / 2 - g * 0.6], [0, lh / 2 + g * 0.6]];
          for (const [ox, oy] of offs) { const r = rect(p.x + ox, p.y + oy, lw, lh); if (free(r)) { best = { x: p.x + ox, y: p.y + oy, r }; break; } }
          if (best) break;
        }
        if (best) break;
      }
      if (!best) for (const p of order) { const r = rect(p.x + lw / 2 + 3, p.y, lw, lh); if (inView(r) && !taken.some(t => hit(r, t))) { best = { x: p.x + lw / 2 + 3, y: p.y, r }; break; } }
      if (!best) { const p = c[Math.floor(c.length / 3)] || pts[0]; best = { x: p.x + lw / 2 + 3, y: p.y, r: rect(p.x + lw / 2 + 3, p.y, lw, lh), clash: true }; }
      out[id] = { x: best.x, y: best.y, w: lw, h: lh, clash: !!best.clash };
      taken.push(grow(best.r, 1));
    }
    return (L.shareCache[key] = out);
  }

  // ---- choose the sizes for a box ----
  function layout(board, box, opts = {}) {
    box = { w: Math.max(120, box && box.w || 800), h: Math.max(120, box && box.h || 600) };
    // first a quick pass on the bare geometry, to find the scale each choice of sizes settles at
    const quick = [];
    for (const sq of [16, 18, 20, 22, 24, 27, 30, 34]) {
      const base = Math.max(sq * 4 + 30, 70);
      for (const f of [1, 1.2, 1.45, 1.75, 2.1, 2.6]) {
        const cw = base * f, leg = Math.min(cw * 0.32, Math.max(18, sq * 1.15));
        let s = 0.8;
        for (let k = 0; k < 4; k++) { const fu = fontFor(s), B = build(board, sq, cw, fu, { ...opts, leg }), bb = roughBox(board, B); const s2 = Math.min(box.w / bb.w, box.h / bb.h); if (Math.abs(s2 - s) < 0.005) { s = s2; break; } s = s2; }
        quick.push({ sq, cw, leg, s, est: Math.min(sq * s, 26) * 2 + s * 4 + Math.min(cw * s / 4, 12) + s * cw / 40 });
      }
    }
    // then the full layout, with spots and labels, for the best few
    quick.sort((a, b) => b.est - a.est);
    const pick = []; for (const sq of [16, 18, 20, 22, 24, 27, 30, 34]) pick.push(...quick.filter(q => q.sq === sq).slice(0, 2));
    pick.sort((a, b) => b.est - a.est);
    let best = null, fallback = null;
    const full = q => {
      let fu = fontFor(q.s), L = solve(board, q.sq, q.cw, fu, box, { ...opts, leg: q.leg, scaleGuess: q.s });
      // labels grow as the board shrinks; settle until they are at least FONT_PX on screen
      for (let k = 0; k < 5 && L.fu * L.scale < FONT_PX - 0.01 && L.fu < 60; k++) L = solve(board, q.sq, q.cw, Math.min(60, Math.max(L.fu + 0.2, FONT_PX / L.scale * 1.01)), box, { ...opts, leg: q.leg, scaleGuess: L.scale });
      if (L.fu * L.scale < FONT_PX - 0.01) { if (!fallback || L.scale > fallback.scale) fallback = L; return; }
      const fill = Math.min(1, L.view.w * L.scale / box.w) + Math.min(1, L.view.h * L.scale / box.h); // a board that fills its box looks less cramped
      L.score = Math.min(L.minSpotPx, SPOT_PX) * 10 + Math.min(q.sq * L.scale, 26) * 2 + Math.min(q.sq * L.scale, 13) * 3 + L.scale * 4 + fill * 5 - L.clashes * 80;
      if (!best || L.score > best.score) best = L;
    };
    for (const q of pick.slice(0, 8)) full(q);
    // a hard board: look at every choice before settling
    if (!best || best.minSpotPx < SPOT_PX - 2 || best.clashes) for (const q of quick) if (!pick.slice(0, 8).includes(q)) full(q);
    return best || fallback;
  }
  // a rough outline of the bare geometry (flasks, plaques, tubes, carboy, trough) with room for the side arm numbers
  function roughBox(board, B) {
    let x1 = 1e9, x2 = -1e9, y1 = 1e9, y2 = -1e9;
    const add = (a, b, c, d) => { x1 = Math.min(x1, a); x2 = Math.max(x2, b); y1 = Math.min(y1, c); y2 = Math.max(y2, d); };
    const sp = B.G.S.img; add(sp.x, sp.x + sp.w, sp.y, sp.y + sp.h);
    for (const id of E.terraces(board)) { const b = B.G[id].box, p = B.plq[id], q = B.plqPos[id]; add(b.x - B.fu * 2.6, b.x + b.w + B.fu * 1.2, q.cy - B.ph / 2, b.y + b.h); add(q.cx - p.w / 2 - p.mark, q.cx + p.w / 2, q.cy, q.cy); }
    for (const id of Object.keys(B.paths)) for (const p of B.paths[id]) add(p.x - B.fu * 1.4, p.x + B.fu * 1.4, p.y, p.y);
    return { w: x2 - x1 + 12, h: B.troughY + B.TH - y1 + 8 };
  }

  const api = { layout, placeShares, FONT_PX, SPOT_PX, RING_PX, dStr, walk };
  if (typeof module !== 'undefined') module.exports = api; else root.AlembicLayout = api;
})(this);
