// Simulation harness: a random bot plays each shipped day under the player's own rules (only legal outlets, the tray, three runs,
// the shut taps closed). It is used to check that the weekly ramp gets harder and that doing nothing loses. It is not a tuning target.
const E = require('../src/engine.js');
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// One game: up to three runs, each a random set of 1..tray corks on legal outlets. Returns the run that solved (1 to 3) or 0.
function randomPlayer(day, r) {
  const ids = E.pluggable(day.board).map(o => o.id), n = day.goal.kind === 'order' ? day.goal.order.length : 1;
  for (let run = 1; run <= E.SCORE.runs; run++) {
    const k = 1 + Math.floor(r() * Math.min(day.tray, ids.length)), set = [], pool = ids.slice();
    for (let i = 0; i < k; i++) set.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
    if (E.meetsGoal(day.board, set, day.goal)) return run;
  }
  return 0;
}
// A bot that keeps the first run's corks and adds one more each run (it learns from nothing: it is only a stand-in for "trying a bit harder").
function stats(days, games, seed = 1) {
  const r = rng(seed), out = {};
  for (const d of days) { const w = new Date(d.date + 'T12:00:00Z').getUTCDay(); const o = out[w] || (out[w] = { days: 0, games: 0, wins: 0 }); o.days++;
    for (let i = 0; i < games; i++) { o.games++; if (randomPlayer(d, r)) o.wins++; } }
  for (const o of Object.values(out)) o.rate = o.wins / o.games;
  return out;
}
module.exports = { randomPlayer, stats };
