// All player-facing text for Alembic. Every number, name and count is templated from game state or from a constant defined
// outside the sentences, so no line types a number. tests/text.test.js scans this file for typed digits and number words
// (lines ending "// helper" are the plural and ordinal helpers, which hold the number words on purpose).
// Words follow src/themes.js of the handoff: Flask, Reservoir, Side arm, Overflow spout, Cork, Y-tube, Shut tap, Trough, Chemist.
(function (root) {
  const E = typeof require !== 'undefined' && typeof module !== 'undefined' ? require('./engine.js') : root.AlembicEngine;
  const S = E.SCORE, BRANCHES = 2, MAX_RUNS = S.runs, STEPS = 2, YEAR = 1860, NAME = 'Alembic', ICON = '⚗️', ADDRESS = 'alembic.adamgriffis.me';

  // ---- helpers ----
  const plural = (n, one, many) => `${n} ${n === 1 ? one : (many || one + 's')}`; // helper
  const times = n => n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`; // helper
  const ordinal = n => ['first', 'second', 'third', 'fourth', 'fifth'][n - 1] || `${n}th`; // helper
  const isAre = n => n === 1 ? 'is' : 'are'; // helper
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const list = (items, joiner = 'and') => items.length <= 1 ? (items[0] || '') : items.slice(0, -1).join(', ') + ' ' + joiner + ' ' + items[items.length - 1];
  const onRun = n => `on the ${ordinal(n)} run`; // helper
  const numWord = n => ['zero', 'one', 'two', 'three', 'four', 'five'][n] || String(n); // helper
  const step = n => `Step ${n}`;

  // ---- control labels: prose that names a control reads it from here, so the words match the buttons ----
  const L = {
    how: 'How to play', rules: 'Rules', lock: 'Lock in guess', open: 'Open the tap', skip: 'Skip', replay: 'Replay run',
    share: 'Share', copied: 'Copied', next: 'Next', back: 'Back', start: 'Play today', close: 'Close', toStep2: `Go to ${step(2).toLowerCase()}`,
    signIn: 'Sign in', trough: 'trough', showResult: 'Show result', menu: 'Menu', feedback: 'Send feedback', signOut: 'Sign out',
  };
  const STEP_NAMES = { 1: 'Read the flow', 2: 'Set the corks' };
  const stepTitle = n => `${step(n)} of ${STEPS}: ${STEP_NAMES[n]}`;

  // ---- names ----
  const flask = (b, id) => `Flask ${b.nodes[id].name}`;
  const flaskList = (b, ids) => list(ids.map(i => flask(b, i)));
  const names = (b, ids) => ids.map(i => b.nodes[i].name);
  const squares = n => plural(n, 'square');
  const sizeText = t => squares(t.w * t.d);
  const shareWords = fr => E.cmp(fr, E.F(1)) === 0 ? 'the whole reservoir' : `${E.shareText(fr)} of the reservoir`;
  const dt = date => { const [y, m, d] = date.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d, 12)); };
  const weekdayName = date => dt(date).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
  const dateLine = date => dt(date).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
  const dateDay = date => dt(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const dayShort = date => dt(date).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
  const orderText = (b, ids) => ids.map(i => b.nodes[i].name).join(', then ');
  const orderRun = (b, events) => events.map(e => names(b, e.ids).join(' and ')).join(', then ');

  // ---- glossary and rules: the rule lines are checked against the engine in tests/text.test.js ----
  const EX = { size: 6 }; // the example in the "fills when" rule
  const GLOSS = [
    ['Reservoir', 'Where all the liquid comes from. It sends out the same amount every moment.'],
    ['Flask', 'A glass flask on the rack. It holds liquid.'],
    ['Size', 'How many squares of liquid a flask holds before it fills up.'],
    ['Y-tube', `A glass fork in a tube. It splits the liquid equally between its ${numWord(BRANCHES)} branches.`],
    ['Side arm', 'A tube from the wall of a flask, part way up. The number beside it is how many squares fill first. Then all new liquid leaves by the side arm.'],
    ['Overflow spout', 'A gap in the lip of a flask. Liquid leaves through it only after the flask fills up.'],
    ['Outlet', 'A Y-tube branch, a side arm or an overflow spout. Each outlet can take a cork.'],
    ['Split', `${cap(numWord(BRANCHES))} open outlets share the liquid equally.`],
    ['Cork', `Closes an outlet. A closed outlet passes nothing. You place corks in ${step(2).toLowerCase()}.`],
    ['Shut tap', 'A red tap with a white bar, shut before you arrived. Its tube is dark. It passes nothing, and you cannot open it.'],
    ['Filled', 'Full to the lip. The chemist wants a certain flask filled first.'],
    ['Trough', 'The stone trough at the bottom. Liquid that leaves the last flasks runs into it.'],
    ['Run', `You press ${L.open} and watch the liquid. You get ${plural(MAX_RUNS, 'run')} in ${step(2).toLowerCase()}.`],
    ["Chemist's best", "The fewest corks that solve today's goal."],
  ];
  const RULES = [
    'The reservoir sends out liquid at a steady rate.',
    'A Y-tube splits the liquid equally between its open branches. If you cork a branch, all the liquid goes down the other.',
    'Liquid fills a flask from the bottom up.',
    'A flask with an open side arm fills up to the arm. The number at the arm says how many squares that takes. After that, all new liquid leaves by the side arm, and the flask never fills up.',
    'A flask fills to the lip when its side arm is corked or it has none. Then it is filled.',
    `A filled flask sends all new liquid out of its open overflow spouts. ${cap(numWord(BRANCHES))} open spouts split it equally.`,
    'A cork closes an outlet. A closed outlet passes nothing. A shut tap is closed from the start, and you cannot open it.',
    `If a filled flask has no open overflow spout, new liquid runs over its edge into the ${L.trough}.`,
    `A flask fills up when it has taken in as many squares of liquid as its size. A flask of ${squares(EX.size)} on ${shareWords(E.F(1, 2))} takes ${times(2)} as long as a flask of the same size on the whole reservoir.`,
    'A tie never counts. To fill first, a flask must fill strictly before every other flask.',
  ];
  // The glossary words that get a dotted underline in running text.
  const TERMS = GLOSS.map(g => g[0]);

  // ---- hints: a one-line note the day a new part shows up ----
  function hint(day) {
    const b = day.board, dow = dt(day.date).getUTCDay();
    const arms = E.outlets(b).some(o => o.type === 'drain');
    if (dow === 1 && arms) return 'New today: side arms. A flask fills up to its side arm, then passes all new liquid on. The number at the arm is how many squares fill first.';
    if (dow === 2) {
      const wide = [...new Set(E.terraces(b).map(id => E.size(b.nodes[id])).filter(s => s > 8))].sort((x, y) => x - y);
      if (wide.length) return `New today: wide flasks of ${list(wide.map(String))} squares. Count the squares, not the width.`;
    }
    if (dow === 3 && day.goal.kind === 'target' && b.nodes[day.goal.target].drain) return "New today: the chemist's flask has its own side arm. While that arm is open, the flask can never fill up.";
    if (dow === 4 && (b.closed || []).length) return 'New today: a shut tap. The red tap with a white bar is shut, and its tube is dark. No liquid passes it, and you cannot open it.';
    if (dow === 0) return 'Sunday: after a flask fills up, its liquid spills onward and changes the flow.';
    return '';
  }

  // ---- step 1 and step 2 ----
  const step1Goal = `Which flask fills first? Tap a flask, then press ${L.lock}.`;
  const step1Pick = (b, id) => `Your guess: ${flask(b, id)}.`;
  const step1None = 'Tap a flask to make your guess.';
  function step2Goal(day) {
    const b = day.board, g = day.goal;
    const how = `Tap an outlet to place a cork.${g.kind === 'target' ? ' Tap a cork to lift it.' : ''}`;
    return g.kind === 'target'
      ? `The chemist wants <b>${flask(b, g.target)}</b> to fill first. ${how}`
      : `The chemist wants ${plural(g.order.length, 'flask')} to fill in this order: <b>${orderText(b, g.order)}</b>. ${how}`;
  }
  const tray = (left, total) => `Corks: ${left} left of ${total}`;
  const runCounter = n => `Run ${n} of ${MAX_RUNS}`;
  const openWhy = (b, first) => `Place a cork. Without changes, ${flask(b, first)} fills first.`;
  const trayFull = total => `All ${plural(total, 'cork')} ${isAre(total)} placed. Lift a cork to move it.`;

  // How the first flask filled, read from a run (step 1 reveal).
  function howFilled(b, run, id) {
    const t = b.nodes[id], segs = run.segments, fr = segs[segs.length - 1].fill[id];
    const same = segs.every(sg => sg.fill[id] && E.cmp(sg.fill[id], fr) === 0);
    const arms = same ? [] : segs.flatMap(sg => sg.reached || []).filter(x => x !== id);
    if (!arms.length) return `${sizeText(t)} on ${shareWords(fr)}`;
    return `${sizeText(t)}, after the ${arms.length === 1 ? 'side arm' : 'side arms'} of ${flaskList(b, arms)} began passing liquid on`;
  }
  function step1Result(b, run, pick) {
    const id = run.events[0].ids[0], how = howFilled(b, run, id), right = pick === id;
    return { right, text: right ? `Right. ${flask(b, id)} filled first: ${how}.` : `Not this time. You picked ${flask(b, pick)}, but ${flask(b, id)} filled first: ${how}.` };
  }
  // A failed step 2 run: say what happened, then what is left.
  function runFailed(b, goal, run, runsUsed) {
    let why;
    if (goal.kind === 'target') {
      const e = run.events[0];
      if (!e) why = `No flask filled. All the liquid ran into the ${L.trough}.`;
      else if (e.tie) why = `${flaskList(b, e.ids)} filled at the same moment. A tie doesn't count.`;
      else why = `${flask(b, e.ids[0])} filled first, before ${flask(b, goal.target)}.`;
    } else {
      const got = orderRun(b, run.events.slice(0, goal.order.length));
      why = got ? `The order was ${got}. The chemist asked for ${orderText(b, goal.order)}.` : `No flask filled. The chemist asked for ${orderText(b, goal.order)}.`;
    }
    const left = MAX_RUNS - runsUsed;
    return left > 0 ? `${why} ${plural(left, 'run')} left. Your corks stay where they are.` : `${why} That was your last run. Here is the chemist's way.`;
  }

  // ---- the end: score, result line, share card ----
  // outcome: { guessRight, solved, corks, best, runs, failed, perfect, goal, history }
  function resultLine(o, b) {
    if (o.perfect) return `Perfect. You read the flow and matched the chemist's best.`;
    if (o.solved) {
      const corkPart = o.corks === o.best ? `with ${plural(o.corks, 'cork')}, the same as the chemist's best` : `with ${plural(o.corks, 'cork')}. The chemist's best was ${o.best}`;
      return `Solved ${onRun(o.runs)} ${corkPart}.` + (o.guessRight ? '' : ` Your ${step(1).toLowerCase()} guess missed.`);
    }
    const wayLine = `The chemist's way used ${plural(o.best, 'cork')}.`;
    const h = o.history || [];
    let why = '';
    if (!h.length) why = '';
    else if (o.goal.kind === 'target') {
      const firsts = h.map(x => x.first);
      if (firsts.every(f => f === firsts[0]) && firsts[0]) why = `${flask(b, firsts[0])} filled first every time. `;
      else if (firsts.every(f => !f)) why = `No flask filled in any run. `;
      else why = `${flask(b, o.goal.target)} never filled first. `;
    } else why = `The chemist's order never happened. `;
    return `Not solved in ${plural(o.runs, 'run')}. ${why}${wayLine}`;
  }
  const label = o => o.perfect ? 'Perfect' : o.solved ? 'Solved' : 'Not solved';
  function share(o, date, number) {
    const corkLine = !o.solved ? `Runs ${o.runs} of ${MAX_RUNS} · chemist best ${o.best}`
      : o.perfect ? `Corks ${o.corks} · run ${o.runs} of ${MAX_RUNS}`
        : `Corks ${o.corks} · chemist best ${o.best} · run ${o.runs} of ${MAX_RUNS}`;
    return `${NAME} #${number} · ${dayShort(date)}\n${STEP_NAMES[1]} 💧${o.guessRight ? '✅' : '❌'}\n${corkLine}\n${ICON.repeat(o.perfect ? 3 : o.solved ? 2 : 1)} ${label(o)}\n${ADDRESS}`;
  }
  const scoreHead = (o, total) => o.perfect ? 'Perfect' : `${total} / ${S.total}`;
  const scoreParts = sc => `${step(1)}: ${sc.s1} of ${S.guess} · ${step(2)}: ${sc.s2} of ${S.solve}`;
  function nextIn(mins) { return `Next puzzle in ${Math.floor(mins / 60)} h ${mins % 60} min.`; }
  const scoreRule = `${step(1)}: ${S.guess} points for a right guess. ${step(2)}: ${S.solve} points for solving ${onRun(1)} with the chemist's best number of corks. Each extra cork costs ${S.extra} points. Each failed run costs ${S.failed} points. A solve always scores at least ${S.floor} points. A full ${S.total} shows Perfect.`;
  const onlyToday = "Only today's puzzle is playable. A new puzzle opens at midnight.";

  // ---- messages ----
  const noPuzzle = { before: 'Alembic has not opened yet. Come back soon.', after: 'There is no puzzle today. Come back soon.', missing: 'There is no puzzle today. Come back soon.', error: 'Today\'s puzzle did not load. Check your connection and reload the page.' };
  const feedbackOff = 'The feedback form did not load. Check your connection and reload the page.';
  const savedOld = "Alembic has changed. Today's puzzle starts fresh.";
  const aria = { board: "Today's flasks", corked: ', corked' };
  const outLabel = (b, o) => {
    const to = o.to === 'river' ? `the ${L.trough}` : (b.nodes[o.to].kind === 'terrace' ? flask(b, o.to) : 'a Y-tube');
    if (o.type === 'drain') return `Side arm of ${flask(b, o.from)}`;
    if (o.type === 'spill') return `Overflow spout from ${flask(b, o.from)} to ${to}`;
    return `Y-tube branch to ${to}`;
  };

  // ---- tutorial: f = AlembicPractice.facts() ----
  const premise = `<p>It is ${YEAR}, and you are the night assistant in a chemist's laboratory. A glass reservoir feeds a rack of flasks through glass tubes.</p><p>Each morning the chemist needs a certain flask filled first for the day's experiment. You set the corks and taps so the liquid reaches the right flask ahead of the rest.</p>`;
  function tutorial(f) {
    const a = f.a, bb = f.b, tie = f.tie, ab = a.board, bbd = bb.board;
    const armNode = ab.nodes[a.armId];
    const parts = tie.parts.map(p => `${squares(p.size)} on ${shareWords(p.share)} takes ${p.size} ÷ ${E.shareText(p.share)} = ${p.time}`);
    return [
      { h: `Welcome to ${NAME}`, body: premise },
      { h: `${cap(numWord(STEPS))} steps a day`, body: `<p>Each day has ${STEPS} steps. Both use the same board.</p><ol><li><b>${step(1)}: ${STEP_NAMES[1]}.</b> Guess which flask fills first. Then watch the liquid run.</li><li><b>${step(2)}: ${STEP_NAMES[2]}.</b> The chemist names a flask. Place corks so that flask fills first. You get ${plural(MAX_RUNS, 'run')}, and fewer corks score more.</li></ol><p class="small">There is no timer.</p>` },
      { h: 'How liquid moves', practice: 'a', body: `<p>Liquid fills a flask from the bottom up. ${flask(ab, a.armId)} has a side arm part way up. The number ${a.armSquares} beside it means ${squares(a.armSquares)} fill first. Then all new liquid leaves by the side arm. A flask without a side arm fills to the lip. Then it is filled, and new liquid spills on down the rack.</p>` },
      { h: 'Y-tubes and corks', practice: 'b', body: `<p>A Y-tube splits the liquid equally. Here ${flask(bbd, bb.firstBefore)} fills first.</p><p>Tap the dashed ring on the branch to ${flask(bbd, bb.corked)} to place a cork. Then press ${L.open}. All the liquid in that branch now goes to the other flask.</p>` },
      { h: 'Read the numbers', body: `<p>The number on each flask plaque is its size in squares. During a run, each tube shows its share of the reservoir.</p><p>Time to fill is size divided by share. ${parts.map(p => `A flask of ${p}.`).join(' ')} ${flaskList(tie.board, tie.ids)} tie, and a tie never counts.</p><p class="small">Tap any underlined word on the page to see what it means. The ${L.rules} button lists every rule.</p>` },
    ];
  }
  const practice = {
    aDone: (f) => `${flask(f.a.board, f.a.first)} filled first. Then it spilled into ${flask(f.a.board, f.a.next)}. ${flask(f.a.board, f.a.neverFills)} never fills up, because its side arm is open.`,
    bNeed: `Place a cork before you press ${L.open}.`, bReady: `Now press ${L.open}.`,
    bDone: (b, id) => `${flask(b, id)} filled first.`,
  };

  const api = { BRANCHES, NAME, ICON, ADDRESS, YEAR, STEPS, MAX_RUNS, LABELS: L, STEP_NAMES, stepTitle, step, plural, times, ordinal, isAre, cap, list, onRun, flask, flaskList, names, squares, sizeText, shareWords,
    weekdayName, dateLine, dateDay, dayShort, orderText, orderRun, GLOSS, RULES, TERMS, hint, step1Goal, step1Pick, step1None, step2Goal, tray, runCounter, openWhy, trayFull, howFilled, step1Result,
    runFailed, resultLine, label, share, scoreHead, scoreParts, nextIn, scoreRule, onlyToday, noPuzzle, savedOld, feedbackOff, aria, outLabel, premise, tutorial, practice, EX };
  if (typeof module !== 'undefined') module.exports = api; else root.AlembicText = api;
})(typeof window !== 'undefined' ? window : globalThis);
