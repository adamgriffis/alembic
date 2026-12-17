// Practice boards for the tutorial. They run on the same engine as the daily, and the tutorial text reads its facts from runs
// of these boards, so a rule change shows up in the text and breaks the tests.
(function (root) {
  const E = typeof require !== 'undefined' && typeof module !== 'undefined' ? require('./engine.js') : root.AlembicEngine;
  const t = (name, w, d, spill, extra = {}) => ({ kind: 'terrace', name, w, d, drain: null, spill, ...extra });
  // Three flasks: a side arm, a filled flask spilling on.
  const A = { start: 'S', closed: [], nodes: {
    S: { kind: 'spring', out: 'A' },
    A: t('Alpha', 2, 2, ['B'], { drain: 'B', dh: 1 }),
    B: t('Beta', 3, 1, ['C']),
    C: t('Gamma', 2, 2, ['river']) } };
  // Four flasks and a Y-tube fork: corking the branch to Alpha hands all of that branch's liquid to Beta.
  const B = { start: 'S', closed: [], nodes: {
    S: { kind: 'spring', out: 'D0' },
    D0: { kind: 'divider', out: ['D1', 'D2'] },
    D1: { kind: 'divider', out: ['A', 'B'] },
    D2: { kind: 'divider', out: ['C', 'D'] },
    A: t('Alpha', 2, 1, ['river']), B: t('Beta', 3, 1, ['river']), C: t('Gamma', 3, 1, ['river']), D: t('Delta', 4, 1, ['river']) } };
  // A tie: Alpha holds 4 squares on half the reservoir, Beta holds 2 on a quarter. Both take the same time.
  const TIE = { start: 'S', closed: [], nodes: {
    S: { kind: 'spring', out: 'D0' },
    D0: { kind: 'divider', out: ['A', 'D1'] },
    D1: { kind: 'divider', out: ['B', 'C'] },
    A: t('Alpha', 4, 1, ['river']), B: t('Beta', 2, 1, ['river']), C: t('Gamma', 6, 1, ['river']) } };
  for (const b of [A, B, TIE]) E.layout(b);

  // What the tutorial says about each board, read from the engine.
  function facts() {
    const ra = E.run(A, [], 3), rb0 = E.run(B, [], 1), cork = 'D1>A', rb1 = E.run(B, [cork], 1), rt = E.run(TIE, [], 1);
    const arm = A.nodes.A, shareOf = (board, r, id) => r.segments[r.segments.length - 1].fill[id];
    const tie = rt.events[0].ids;
    return {
      a: { board: A, run: ra, armId: 'A', armSquares: E.drainVol(arm), first: ra.events[0].ids[0], next: ra.events[1].ids[0], neverFills: 'A' },
      b: { board: B, cork, before: rb0, after: rb1, firstBefore: rb0.events[0].ids[0], firstAfter: rb1.events[0].ids[0], corked: 'A' },
      tie: { board: TIE, ids: tie, tied: rt.events[0].tie,
        parts: tie.map(id => ({ id, size: E.size(TIE.nodes[id]), share: shareOf(TIE, rt, id), time: E.num(rt.events[0].t) })) },
    };
  }
  const api = { A, B, TIE, facts };
  if (typeof module !== 'undefined') module.exports = api; else root.AlembicPractice = api;
})(typeof window !== 'undefined' ? window : globalThis);
