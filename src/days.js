// Today's puzzle, chosen by the server's clock. The page never picks a day itself and never holds another day.
const days = require('../data/days.json');
function clock() { // ALEMBIC_NOW pins the clock for tests and previews; a production deployment ignores it.
  const pinned = process.env.ALEMBIC_NOW;
  return pinned && process.env.VERCEL_ENV !== 'production' ? Date.parse(pinned) : Date.now();
}
/** Today's date (YYYY-MM-DD) in a time zone. An unknown zone counts as UTC. */
function dateInZone(nowMs, tz) {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(nowMs));
    const g = k => parts.find(p => p.type === k).value;
    return `${g('year')}-${g('month')}-${g('day')}`;
  } catch (e) { return dateInZone(nowMs, 'UTC'); }
}
const first = () => days[0].date, last = () => days[days.length - 1].date;
/** What the page may see of a day: the board, the goal, the tray and the chemist's best count. Not the chemist's corks, the step 1 answer or the generator's notes. */
function publicDay(d) {
  const { date, number, day, board, tray, best, goal } = d;
  return { date, number, day, board, tray, best, goal };
}
function today(tz, nowMs = clock(), list = days) {
  const date = dateInZone(nowMs, tz);
  const d = list.find(x => x.date === date);
  if (d) return { status: 'ok', date, puzzle: publicDay(d) };
  return { status: date < list[0].date ? 'before' : date > list[list.length - 1].date ? 'after' : 'missing', date };
}
module.exports = { clock, dateInZone, today, publicDay, first, last, days };
