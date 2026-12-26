// Browser tests (Playwright + Chromium). CHROMIUM_PATH=/opt/pw-browsers/chromium by default. Sections: npm run test:browser -- layout
// Tracing is never switched on (the equivalent of `--trace off`).
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const { atest, done, assert, eq, days } = require('./lib.js');
const E = require('../src/engine.js'), T = require('../src/text.js');
const srv = require('../scripts/dev-server.js');
const D = days(), want = process.argv.slice(2).filter(a => !a.startsWith('-'));
const run = name => !want.length || want.includes(name);
const PAGE = fs.readFileSync(path.join(__dirname, '../src/page.html'), 'utf8');
const SAVE_VERSION = +PAGE.match(/SAVE_VERSION = (\d+)/)[1], L = T.LABELS;
const PORT = 5392, URL = 'http://localhost:' + PORT + '/';
const dowOf = d => new Date(d.date + 'T12:00:00Z').getUTCDay();
const nFlasks = d => E.terraces(d.board).length;
const sundays = D.filter(d => dowOf(d) === 0), sunday = sundays[0], monday = D.find(d => dowOf(d) === 1), thursday = D.find(d => dowOf(d) === 4), saturday = D.find(d => dowOf(d) === 6), longDate = D.find(d => d.date === '2027-12-29'); // Wednesday, December 29 with a three-digit number: the widest header
const widest = D.filter(d => dowOf(d) === 0).sort((a, b) => b.board.cols * b.board.rows - a.board.cols * a.board.rows)[0]; // the biggest Sunday board
const setNow = d => { process.env.ALEMBIC_NOW = d.date + 'T15:00:00Z'; };
let browser;
async function page(vw, vh, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, hasTouch: !!opts.touch, isMobile: !!opts.touch, deviceScaleFactor: 1 });
  const p = await ctx.newPage(); p.errs = [];
  p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|fonts\.g/.test(m.text())) p.errs.push(m.text()); });
  await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await p.route(/play\.adamgriffis\.me/, r => opts.feedback === false ? r.abort() : r.fulfill({ contentType: 'text/javascript', body: 'window.GriffisFeedback = { init(o) { this.o = o; }, open() { window.__fb = { app: this.o.app, context: this.o.context(), menuShut: document.getElementById("menu").hidden }; } };' }));
  if (opts.account) await fakeAccount(p, opts.account);
  if (opts.seen !== false) await p.addInitScript(() => { try { if (!localStorage.getItem('alembic.tutorialSeen')) localStorage.setItem('alembic.tutorialSeen', 'true'); } catch (e) {} });
  if (opts.init) await p.addInitScript(opts.init);
  p.ctx = ctx; return p;
}
// The real account bundle, built with a made-up project, and that project's answers. `username` null is a signed-out visitor.
const AVATAR = fs.readFileSync(path.join(__dirname, '../public/icon-192.png'));
let accountJs;
async function fakeAccount(p, { username }) {
  accountJs = accountJs || require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../src/account.mjs')], bundle: true, format: 'iife', write: false, define: { __SUPABASE_URL__: '"https://fake.supabase.co"', __SUPABASE_KEY__: '"fake"' } }).outputFiles[0].text;
  await p.route('**/account.js', r => r.fulfill({ contentType: 'text/javascript', body: accountJs }));
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  await p.route(/fake\.supabase\.co/, r => r.request().method() === 'OPTIONS' ? r.fulfill({ headers }) : r.fulfill({ headers, json: r.request().url().includes('/profiles') ? [{ username, avatar: 'ball:space' }] : [] }));
  await p.route(/login\.adamgriffis\.me\/avatars/, r => r.fulfill({ contentType: 'image/png', body: AVATAR }));
  if (username) await p.addInitScript(() => {
    const b = o => btoa(JSON.stringify(o)).replace(/=/g, ''), exp = 4102444800;
    if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', 'yes'); localStorage.setItem('sb-fake-auth-token', JSON.stringify({ access_token: [b({ alg: 'HS256', typ: 'JWT' }), b({ sub: 'u1', exp }), 'x'].join('.'), refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: exp, user: { id: 'u1' } })); }
  });
}
async function open(p, d, q = '') { setNow(d); await p.goto(URL + q); await p.waitForSelector('#board .terrace'); }
const box = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height, shown: e.offsetParent !== null || getComputedStyle(e).position === 'fixed' }; }, sel);
const boxes = (p, sel) => p.$$eval(sel, es => es.map(e => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height, id: e.dataset.id || e.dataset.out || '' }; }));
const overlap = (a, b) => a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1;
const inside = (b, w, h) => b.l >= -0.5 && b.r <= w + 0.5 && b.t >= -0.5 && b.b <= h + 0.5;
const answer = d => E.run(d.board, [], 1).events[0].ids[0];
const way = d => E.solve(d.board, d.goal, d.best).sols[0];
const pickFlask = (p, id) => p.click(`#board .terrace[data-id="${id}"] .plaque`);
async function toStep2(p, d, guess) {
  await pickFlask(p, guess === undefined ? answer(d) : guess); await p.click('#lock'); await p.click('#skip'); await p.waitForSelector('#toS2'); await p.click('#toS2'); await p.waitForSelector('#go');
}
const cork = (p, ids) => Promise.all([]).then(async () => { for (const id of ids) await p.click(`#board .hit[data-out="${id}"]`); });
const failingSet = d => { const o = E.pluggable(d.board).map(x => x.id); for (const id of o) if (!E.meetsGoal(d.board, [id], d.goal)) return [id]; };
const resultOf = p => p.textContent('#result');

(async () => {
  const server = await srv.start(PORT);
  require('child_process').execSync('node scripts/build.js', { cwd: path.join(__dirname, '..'), stdio: 'ignore' });
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });

  if (run('layout')) {
    const SIZES = [['1366x768', 1366, 768], ['1440x900', 1440, 900], ['1920x1080', 1920, 1080], ['phone portrait', 375, 812, true], ['phone landscape', 812, 375, true]];
    // the biggest Sunday, a plain Sunday, Thursday, Monday, and three boards that once crowded their cork spots or labels
    const named = ['2026-12-17', '2026-12-21', '2027-10-17'].map(dt => D.find(d => d.date === dt));
    const LAYOUT_DAYS = [...new Set([widest, sunday, thursday, monday, ...named])];
    const checkLayout = async (p, name, w, h, state) => {
      const out = {}; for (const k of ['header', '.boardwrap', '#board', '#panel', '#controls', '#step', '#goal', '#howBtn', '#rulesBtn', 'header h1', '#date']) out[k] = await box(p, k);
      const dims = await p.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight, document.getElementById('panel').scrollHeight, document.getElementById('panel').clientHeight]);
      for (const k of ['header', '.boardwrap', '#board', '#panel', '#controls', '#howBtn', '#rulesBtn']) { const b = out[k]; assert(b && b.shown, `${state} ${k} is not shown`); assert(inside(b, w, h), `${state} ${k} not fully visible in ${w}x${h}: ${JSON.stringify(b)}`); }
      assert(dims[0] <= w + 1, `${state} horizontal scroll ${dims[0]} > ${w}`); assert(dims[1] <= h + 1, `${state} vertical scroll ${dims[1]} > ${h}`); assert(dims[2] <= dims[3] + 1, `${state} the panel scrolls (${dims[2]} > ${dims[3]})`);
      assert(!overlap(out['.boardwrap'], out['#panel']), `${state} board overlaps panel`);
      const hdr = ['header h1', '#date', '#howBtn', '#rulesBtn']; for (let i = 0; i < hdr.length; i++) for (let j = i + 1; j < hdr.length; j++) assert(!overlap(out[hdr[i]], out[hdr[j]]), `${state} ${hdr[i]} overlaps ${hdr[j]}`);
      const inner = await p.$$eval('#panel > *, #controls button, #controls .tray, #controls .small', es => es.filter(e => e.offsetParent !== null && e.getBoundingClientRect().height).map(e => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, id: e.id || e.className }; }));
      const kids = await p.$$eval('#panel > *', es => es.filter(e => e.offsetParent !== null && e.getBoundingClientRect().height).map(e => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, id: e.id }; }));
      for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) assert(!overlap(kids[i], kids[j]), `${state} #${kids[i].id} overlaps #${kids[j].id}`);
      // labels and counters on the board do not overlap each other: plaques, side arm numbers, share labels
      const items = [...(await boxes(p, '#board .plaque')).map(b => ({ ...b, k: 'plaque' })), ...(await boxes(p, '#board .dtag')).map(b => ({ ...b, k: 'arm number' })), ...(await boxes(p, '#board .share-tag')).map(b => ({ ...b, k: 'share label' }))];
      for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) if (items[i].k === items[j].k || items[i].k !== 'share label' && items[j].k !== 'share label' || true) assert(!overlap(items[i], items[j]), `${state} ${items[i].k} overlaps ${items[j].k} at ${name} (${items[i].id}/${items[j].id})`);
      for (const b of items) assert(inside(b, w, h), `${state} a ${b.k} leaves the screen`);
    };
    for (const d of LAYOUT_DAYS) for (const [name, w, h, touch] of SIZES) await atest(`layout ${name} ${d.date} (${nFlasks(d)} flasks, ${d.board.cols}x${d.board.rows}): step 1 and step 2 fit without scrolling, nothing overlaps`, async () => {
      const p = await page(w, h, { touch }); await open(p, d);
      await checkLayout(p, name, w, h, 'step 1');
      await toStep2(p, d); await cork(p, way(d)); await checkLayout(p, name, w, h, 'step 2');
      const hits = await boxes(p, '#board .hit');
      // Each cork target is as wide as the gap to its nearest neighbour allows (a tap picks the nearest cork spot), capped at the full target size.
      const cen = hits.map(b => ({ x: b.l + b.w / 2, y: b.t + b.h / 2, w: Math.min(b.w, b.h) })), eff = cen.map(c => Math.min(c.w, ...cen.filter(o => o !== c).map(o => Math.hypot(o.x - c.x, o.y - c.y))));
      const min = Math.min(...eff); if (process.env.SHOWHITS) console.log(name, d.date, Math.round(min));
      assert(min >= 20, `cork targets are ${Math.round(min)}px at ${name}`);
      assert(!p.errs.length, p.errs.join('; ')); await p.ctx.close();
    });
  }

  if (run('header') || run('layout')) {
    const WIDTHS = [['1366x768', 1366, 768], ['1440x900', 1440, 900], ['1920x1080', 1920, 1080], ['tablet portrait', 768, 1024, true], ['wide phone', 430, 932, true], ['phone', 393, 852, true], ['phone portrait', 375, 812, true], ['narrow phone', 360, 780, true], ['smallest phone', 320, 568, true], ['phone landscape', 812, 375, true]];
    // one lane per player, side by side: each test has its own browser context
    await Promise.all([null, 'abgriff', 'WWWWWWWWWWWWWWWW'].map(async username => { for (const [name, w, h, touch] of WIDTHS) await atest(`header ${name}, ${username ? 'signed in as ' + username : 'signed out'}: nothing overlaps or spills, and the picture shows`, async () => {
      const p = await page(w, h, { touch, account: { username } }); await open(p, longDate); await p.waitForSelector('#acct .chip');
      if (username) await p.waitForFunction(() => { const i = document.querySelector('#acct img'); return i && i.complete; });
      const head = await box(p, 'header'), parts = await p.$$eval('header h1, header .date, header button, header a, header img', es => es.filter(e => e.offsetParent !== null && !e.closest('#menu')).map(e => { const r = document.createRange(); r.selectNodeContents(e); const b = e.getBoundingClientRect(), n = e.querySelector('.name'), t = e.tagName === 'IMG' || (n && !n.offsetWidth) ? b : n ? n.getBoundingClientRect() : r.getBoundingClientRect(); /* a long name is cut with dots: its box counts, not its hidden text */ return { id: e.id || e.className || e.tagName, img: e.tagName === 'IMG', l: Math.min(b.left, t.left), r: Math.max(b.right, t.right), t: b.top, b: b.bottom, w: b.width, h: b.height }; }));
      for (const b of parts) { assert(inside(b, w, h), `${b.id} leaves the screen`); assert(b.l >= head.l && b.r <= head.r && b.t >= head.t && b.b <= head.b, `${b.id} spills out of the header`); }
      const solid = parts.filter(b => !b.img); for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) assert(!overlap(solid[i], solid[j]), `${solid[i].id} overlaps ${solid[j].id}`);
      if (username) { const img = parts.find(b => b.img); assert(img && img.w >= 20 && img.h >= 20, 'the player\'s picture is squeezed: ' + JSON.stringify(img)); }
      assert(head.h <= 46, `the header is ${head.h}px tall: it wrapped onto a second row. Widths: ${parts.map(b => b.id + ' ' + Math.round(b.w)).join(', ')} in ${Math.round(head.w)}`);
      if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, `${name.replace(/ /g, '-')}-${(username || 'out').slice(0, 7)}.png`) });
      assert(!p.errs.length, p.errs.join('; ')); await p.ctx.close();
    }); }));
  }

  if (run('header')) {
    const S = [saturday, 375, 812, { touch: true, account: { username: 'abgriff' } }];
    await atest('the menu opens Send feedback for this app with the state of the game, and is shut before the screenshot', async () => {
      const [d, w, h, o] = S, p = await page(w, h, o); await open(p, d); await pickFlask(p, answer(d)); await p.waitForFunction(() => window.GriffisFeedback && window.GriffisFeedback.o);
      eq(await p.getAttribute('#menuBtn', 'aria-label'), L.menu); eq(await p.isVisible('#menu'), false); await p.click('#menuBtn'); eq(await p.textContent('#feedbackBtn'), L.feedback);
      const m = await box(p, '#menu'); assert(inside(m, w, h), 'the menu leaves the screen'); await p.click('#feedbackBtn');
      const f = await p.evaluate(() => window.__fb); eq([f.app, f.menuShut, f.context.date, f.context.pick], ['alembic', true, d.date, answer(d)]); assert(!p.errs.length, p.errs.join('; ')); await p.ctx.close();
    });
    await atest('if the feedback form did not load, Send feedback says so; a tap outside or Escape shuts the menu', async () => {
      const [d, w, h, o] = S, p = await page(w, h, { ...o, feedback: false }); await open(p, d); await p.click('#menuBtn'); await p.click('#feedbackBtn'); eq(await p.isVisible('#feedbackWhy'), true); eq(await p.textContent('#feedbackWhy'), T.feedbackOff);
      await p.click('#step'); eq(await p.isVisible('#menu'), false); await p.click('#menuBtn'); eq(await p.isVisible('#feedbackWhy'), false); await p.keyboard.press('Escape'); eq(await p.isVisible('#menu'), false); await p.ctx.close();
    });
    await atest('Sign out is in the menu only while someone is signed in, and it signs out', async () => {
      const [d, w, h, o] = S, p = await page(w, h, o); await open(p, d); await p.waitForSelector('#acct img'); await p.click('#menuBtn'); await p.click('#signOutBtn'); await p.waitForSelector('#acct [data-signin]');
      await p.click('#menuBtn'); eq(await p.isVisible('#signOutBtn'), false); eq(await p.isVisible('#feedbackBtn'), true); assert(!p.errs.length, p.errs.join('; ')); await p.ctx.close();
    });
    await atest('the Sign in chip appears even when account.js arrives after the puzzle', async () => {
      const p = await page(375, 812, { account: { username: null } }); await p.route('**/account.js', async r => { await p.waitForSelector('#board .terrace', { state: 'attached' }); await r.fulfill({ contentType: 'text/javascript', body: accountJs }); });
      await open(p, saturday); await p.waitForSelector('#acct [data-signin]', { timeout: 5000 }); await p.ctx.close();
    });
  }

  if (run('play')) {
    await atest('a double tap never zooms the page on a phone', async () => {
      const p = await page(844, 390, { touch: true }); await open(p, D[0]);
      const r = await p.evaluate(() => {
        const e = new MouseEvent('dblclick', { bubbles: true, cancelable: true }); document.body.dispatchEvent(e);
        return { ta: getComputedStyle(document.documentElement).touchAction, prevented: e.defaultPrevented };
      });
      eq(r.ta, 'manipulation'); assert(r.prevented, 'a double click is not cancelled'); assert(!p.errs.length, p.errs.join('; ')); await p.ctx.close();
    });
    await atest('the first visit opens the tutorial with the premise before any rule, and a reload does not repeat it', async () => {
      const p = await page(1366, 768, { seen: false }); await open(p, monday);
      await p.waitForSelector('#tut[open]'); eq(await p.textContent('#tutCard h2'), 'Welcome to Alembic'); const t0 = await p.textContent('#tutCard'); assert(t0.includes('chemist') && t0.includes('reservoir') && t0.includes('flasks'));
      assert(!t0.includes('Lock in guess') && !t0.includes('Y-tube'), 'no mechanic on page one');
      const heads = [await p.textContent('#tutCard h2')]; for (let i = 0; i < 4; i++) { await p.click('#tNext'); heads.push(await p.textContent('#tutCard h2')); if (i === 1) { await p.click('#tutRun'); await p.click('#tutRun'); } }
      eq(heads.length, 5); eq(await p.textContent('#tNext'), L.start); await p.click('#tNext'); assert(!(await p.$('#tut[open]')));
      await p.reload(); await p.waitForSelector('#board .terrace'); assert(!(await p.$('#tut[open]')), 'the tutorial came back');
      await p.click('#howBtn'); await p.waitForSelector('#tut[open]'); assert(!p.errs.length, p.errs.join('; ')); await p.ctx.close();
    });
    await atest('the tutorial practice boards run on the engine: the side arm flask never fills, a cork changes the winner', async () => {
      const p = await page(1366, 768); await open(p, monday); await p.click('#howBtn'); await p.click('#tNext'); await p.click('#tNext');
      assert((await p.textContent('#tutCard')).includes('Flask Alpha has a side arm')); await p.click('#tutRun'); await p.waitForFunction(() => document.getElementById('tutRes').textContent.length > 5, null, { timeout: 8000 });
      const f = require('../src/practice.js').facts(); eq(await p.textContent('#tutRes'), T.practice.aDone(f));
      await p.click('#tNext'); eq(await p.textContent('#tutRes'), T.practice.bNeed); eq(await p.isVisible('#tutSvg .hit'), true);
      await p.click(`#tutSvg .hit[data-out="${f.b.cork}"]`); eq(await p.textContent('#tutRes'), T.practice.bReady); await p.click('#tutRun');
      await p.waitForFunction(() => document.getElementById('tutRes').textContent.includes('filled first'), null, { timeout: 8000 }); eq(await p.textContent('#tutRes'), T.practice.bDone(f.b.board, f.b.firstAfter)); await p.ctx.close();
    });
    await atest('Rules lists every rule and defines every term; tapping an underlined word opens its line', async () => {
      const p = await page(1366, 768); await open(p, thursday); await p.click('#rulesBtn'); await p.waitForSelector('#rules[open]');
      eq(await p.$$eval('#rulesCard ol li', e => e.map(x => x.textContent)), T.RULES); eq(await p.$$eval('#rulesCard table td:first-child', e => e.map(x => x.textContent)), T.GLOSS.map(g => g[0]));
      assert((await p.textContent('#rulesCard')).includes(T.scoreRule)); await p.click('#rulesClose');
      await p.click('#goal .term'); const term = await p.$eval('#goal .term', e => e.dataset.term); assert((await p.textContent('#tip')).includes(T.GLOSS.find(g => g[0] === term)[1])); await p.ctx.close();
    });
    await atest('step 1: Lock in guess says why it is off, a guess is marked, labels appear only after the run, and the result matches the engine', async () => {
      const d = thursday, p = await page(1366, 768); await open(p, d);
      eq(await p.textContent('#step'), T.stepTitle(1)); eq(await p.isDisabled('#lock'), true); eq(await p.textContent('#why'), T.step1None); eq(await p.$$eval('#board .share-tag', e => e.length), 0, 'no flow numbers before the guess');
      const f = answer(d), other = E.terraces(d.board).find(i => i !== f);
      await pickFlask(p, other); eq(await p.isDisabled('#lock'), false); eq(await p.textContent('#why'), T.step1Pick(d.board, other)); await pickFlask(p, f); eq(await p.$$eval('#board .terrace.picked', e => e.map(x => x.dataset.id)), [f]);
      await p.click('#lock'); await p.click('#skip'); await p.waitForSelector('#toS2');
      eq(await resultOf(p), T.step1Result(d.board, E.run(d.board, [], 1), f).text); assert((await p.textContent('#result')).startsWith('Right.'));
      const fr = E.run(d.board, [], 1).segments[E.run(d.board, [], 1).segments.length - 1].chan, want = Object.keys(fr).filter(k => !k.startsWith('S>')).sort();
      eq((await p.$$eval('#board .share-tag', e => e.map(x => x.dataset.out))).sort(), want, 'a label for every flowing tube');
      for (const k of want) eq(await p.$eval(`#board .share-tag[data-out="${k.replace(/"/g, '')}"] text`, e => e.textContent), E.shareText(fr[k]));
      assert(await p.isVisible('#replay')); assert(!p.errs.length, p.errs.join('; ')); await p.ctx.close();
    });
    await atest('a wrong guess says so, names the flask that filled first, and still leads to step 2', async () => {
      const d = monday, p = await page(1366, 768); await open(p, d); const f = answer(d), other = E.terraces(d.board).find(i => i !== f);
      await pickFlask(p, other); await p.click('#lock'); await p.click('#skip'); await p.waitForSelector('#toS2');
      const t = await resultOf(p); assert(t.startsWith('Not this time. You picked ' + T.flask(d.board, other)) && t.includes(T.flask(d.board, f) + ' filled first'), t); await p.ctx.close();
    });
    await atest('step 2: the corks go only on legal outlets, Open the tap says why it is off, the tray counts, labels come from the engine', async () => {
      const d = thursday, p = await page(1366, 768); await open(p, d); await toStep2(p, d);
      eq(await p.textContent('#step'), T.stepTitle(2)); eq(await p.isDisabled('#go'), true); eq(await p.textContent('#why'), T.openWhy(d.board, answer(d))); eq(await p.textContent('#runNo'), T.runCounter(1));
      eq((await p.$$eval('#board .hit', e => e.map(x => x.dataset.out))).sort(), E.pluggable(d.board).map(o => o.id).sort(), 'every legal outlet is a target and nothing else is');
      eq(await p.$$eval('#board .shut', e => e.length), d.board.closed.length, 'a shut tap is drawn, and cannot be corked'); eq(await p.$$eval('#board .gshut', e => e.length), d.board.closed.length, 'the tube behind a shut tap is darkened');
      eq(await p.textContent('#trayText'), T.tray(d.tray, d.tray)); assert((await p.textContent('#goal')).includes(T.flask(d.board, d.goal.target)));
      const ids = E.pluggable(d.board).map(o => o.id); await cork(p, [ids[0]]); eq(await p.textContent('#trayText'), T.tray(d.tray - 1, d.tray)); eq(await p.isDisabled('#go'), false); assert(!(await p.$('#why')));
      // the flow labels are the engine's preview for the corks placed
      const pre = E.preview(d.board, [ids[0]]), want = Object.keys(pre).filter(k => !k.startsWith('S>')).sort(); eq((await p.$$eval('#board .share-tag', e => e.map(x => x.dataset.out))).sort(), want);
      for (const k of want) eq(await p.$eval(`#board .share-tag[data-out="${k}"] text`, e => e.textContent), E.shareText(pre[k]));
      await cork(p, [ids[0]]); eq(await p.textContent('#trayText'), T.tray(d.tray, d.tray)); eq(await p.isDisabled('#go'), true, 'lifting the cork switches the button off again');
      await cork(p, ids.slice(0, d.tray)); await p.click(`#board .hit[data-out="${ids[d.tray]}"]`); eq(await resultOf(p), T.trayFull(d.tray));
      assert(!p.errs.length, p.errs.join('; ')); await p.ctx.close();
    });
    await atest('side arm numbers on the board are width times arm height', async () => {
      const d = D.find(x => dowOf(x) === 3), p = await page(1366, 768); await open(p, d);
      const nums = (await p.$$eval('#board .dtag + text, #board .dnum', e => e.map(x => +x.textContent))).sort(), want = E.terraces(d.board).filter(i => d.board.nodes[i].drain).map(i => E.drainVol(d.board.nodes[i])).sort();
      eq(nums, want); await p.ctx.close();
    });
    await atest('solving with the chemist\'s best on the first run shows Perfect; a reload shows the same share card at once, with no replay', async () => {
      const d = thursday, p = await page(1366, 768); await open(p, d); await toStep2(p, d); await cork(p, way(d)); await p.click('#go'); await p.click('#skip'); await p.waitForSelector('#res[open]');
      const share = await p.textContent('#shareTxt'); eq(share, T.share({ perfect: true, guessRight: true, solved: true, corks: d.best, best: d.best, runs: 1 }, d.date, d.number));
      eq(await p.textContent('#resHead'), 'Perfect'); assert(!(await p.textContent('#resCard')).includes('par')); assert((await p.textContent('#resLine')).startsWith('Perfect.'));
      assert(!/\b(fact|trivia|did you know)\b/i.test(await p.textContent('#resCard')), 'no fact on the card'); assert((await p.textContent('#next')).startsWith('Next puzzle in '));
      await p.reload(); await p.waitForSelector('#res[open]'); eq(await p.textContent('#shareTxt'), share); eq(await p.textContent('#resHead'), 'Perfect');
      await p.click('#resClose'); eq(await p.$$eval('#board .hit', e => e.length), 0, 'no corks can be moved after finishing'); assert(await p.isVisible('#seeRes')); eq(await p.$$eval('#lock, #go', e => e.length), 0);
      await p.click('#seeRes'); await p.waitForSelector('#res[open]'); assert(!p.errs.length, p.errs.join('; ')); await p.ctx.close();
    });
    await atest('a wrong first run says who filled first and how many runs are left, keeps the corks, and a later solve scores less', async () => {
      const d = thursday, p = await page(1366, 768); await open(p, d); await toStep2(p, d, E.terraces(d.board).find(i => i !== answer(d)));
      const bad = failingSet(d); await cork(p, bad); await p.click('#go'); await p.click('#skip'); await p.waitForSelector('#go:not([disabled])');
      eq(await resultOf(p), T.runFailed(d.board, d.goal, E.run(d.board, bad, 1), 1)); eq(await p.textContent('#runNo'), T.runCounter(2)); eq(await p.$$eval('#board .hitring.on', e => e.length), 1, 'the cork stays');
      await cork(p, bad); await cork(p, way(d)); await p.click('#go'); await p.click('#skip'); await p.waitForSelector('#res[open]');
      const sc = E.score({ guessRight: false, solved: true, plugs: d.best, best: d.best, failedRuns: 1 });
      eq(await p.textContent('#resHead'), `${sc.total} / 100`); eq(await p.textContent('#resLine'), `Solved on the second run with ${T.plural(d.best, 'cork')}, the same as the chemist's best. Your step 1 guess missed.`);
      eq(await p.textContent('#resParts'), T.scoreParts(sc)); assert(!p.errs.length, p.errs.join('; ')); await p.ctx.close();
    });
    await atest('three failed runs show the chemist\'s way, then the end card says Not solved', async () => {
      const d = thursday, p = await page(1366, 768); await open(p, d); await toStep2(p, d); const bad = failingSet(d); await cork(p, bad);
      for (let i = 1; i <= 2; i++) { await p.click('#go'); await p.click('#skip'); await p.waitForSelector('#go:not([disabled])'); eq(await resultOf(p), T.runFailed(d.board, d.goal, E.run(d.board, bad, 1), i)); }
      await p.click('#go'); await p.click('#skip'); await p.waitForSelector('#res[open]', { timeout: 15000 });
      const t = await p.textContent('#resLine'); assert(t.startsWith('Not solved in 3 runs. '), t); assert(t.includes(`The chemist's way used ${T.plural(d.best, 'cork')}.`)); assert(/filled first every time|never filled first|No flask filled/.test(t), t);
      assert((await p.textContent('#shareTxt')).includes('⚗️ Not solved')); eq(await p.$$eval('#board .cork, #board image[href$="cork.png"]', e => e.length), d.best, "the chemist's corks are on the board");
      await p.reload(); await p.waitForSelector('#res[open]'); assert((await p.textContent('#resLine')).startsWith('Not solved')); await p.ctx.close();
    });
    await atest('Sunday asks for an order, and a wrong order says what happened and what was asked', async () => {
      const d = sunday, p = await page(1366, 768); await open(p, d); await toStep2(p, d);
      assert((await p.textContent('#goal')).includes(T.orderText(d.board, d.goal.order))); eq(await p.$$eval('#board .ord', e => e.length), 3);
      const bad = failingSet(d); await cork(p, bad); await p.click('#go'); await p.click('#skip'); await p.waitForSelector('#go:not([disabled])', { timeout: 15000 });
      const t = await resultOf(p); assert(t.startsWith('The order was ') || t.startsWith('No flask filled'), t); assert(t.includes('The chemist asked for ' + T.orderText(d.board, d.goal.order)), t); await p.ctx.close();
    });
    await atest('Share copies or shares the result text, and there is no timer anywhere', async () => {
      const d = monday, p = await page(1366, 768); await p.ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {}); await open(p, d); await toStep2(p, d); await cork(p, way(d)); await p.click('#go'); await p.click('#skip'); await p.waitForSelector('#res[open]');
      await p.evaluate(() => { navigator.share = undefined; }); await p.click('#shareBtn'); const t = await p.textContent('#shareTxt');
      await p.waitForFunction(() => document.getElementById('shareBtn').textContent === 'Copied', null, { timeout: 3000 }).catch(() => {}); const clip = await p.evaluate(() => navigator.clipboard.readText().catch(() => null)); if (clip !== null) eq(clip, t);
      const html = await p.content(); assert(!/\b(timer|stopwatch|countdown)\b/i.test(html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, ''))); await p.ctx.close();
    });
    await atest('only today is playable: a date in the address changes nothing, and there is no day picker', async () => {
      const p = await page(1366, 768); await open(p, thursday, '?date=' + monday.date + '&day=1'); assert((await p.textContent('#date')).includes('#' + thursday.number)); eq(await p.$$eval('.mock, [data-day]', e => e.length), 0); await p.ctx.close();
    });
    await atest('before the first day the page says there is no puzzle', async () => {
      const p = await page(1366, 768); process.env.ALEMBIC_NOW = '2026-12-01T12:00:00Z'; await p.goto(URL); await p.waitForSelector('#msg:not([hidden])');
      eq(await p.textContent('#msg'), T.noPuzzle.before); assert(await p.$eval('#game', e => e.hidden)); await p.ctx.close();
    });
    await atest('the account is off without keys: no sign-in chip and no errors', async () => {
      const p = await page(1366, 768); await open(p, monday); assert(await p.$eval('#acct', e => e.hidden)); eq(await p.evaluate(() => window.AlembicAccount.state()), 'off'); assert(!p.errs.length, p.errs.join('; ')); await p.ctx.close();
    });
  }

  if (run('saves')) {
    await atest('a guess and the corks placed are restored after a reload', async () => {
      const d = thursday, p = await page(1366, 768); await open(p, d); await pickFlask(p, answer(d)); await p.reload(); await p.waitForSelector('#board .terrace');
      eq(await p.$$eval('#board .terrace.picked', e => e.map(x => x.dataset.id)), [answer(d)]); await p.click('#lock'); await p.click('#skip'); await p.waitForSelector('#toS2');
      await p.reload(); await p.waitForSelector('#toS2'); assert((await resultOf(p)).startsWith('Right.')); await p.click('#toS2'); await p.waitForSelector('#go');
      const ids = E.pluggable(d.board).map(o => o.id); await cork(p, ids.slice(0, 2)); await p.reload(); await p.waitForSelector('#go'); eq(await p.$$eval('#board .hitring.on', e => e.length), 2);
      eq(await p.textContent('#trayText'), T.tray(d.tray - 2, d.tray)); await p.ctx.close();
    });
    await atest('a failed run survives a reload: the run count, the corks and the result line', async () => {
      const d = thursday, p = await page(1366, 768); await open(p, d); await toStep2(p, d); const bad = failingSet(d); await cork(p, bad); await p.click('#go'); await p.click('#skip'); await p.waitForSelector('#go:not([disabled])');
      const line = await resultOf(p); await p.reload(); await p.waitForSelector('#go'); eq(await p.textContent('#runNo'), T.runCounter(2)); eq(await resultOf(p), line); eq(await p.$$eval('#board .hitring.on', e => e.length), 1); await p.ctx.close();
    });
    await atest('an old save is discarded with a message, never resumed', async () => {
      const d = monday, p = await page(1366, 768, { init: `localStorage.setItem('alembic.save', JSON.stringify({ v: ${SAVE_VERSION - 1}, date: '${monday.date}', phase: 'end', pick: 'T0', guessRight: true, plugs: [], runs: 1, failed: 0, solved: true, plugsUsed: 1, history: [], done: { score: 100, s1: 30, s2: 70, perfect: true } }))` });
      await open(p, d); assert(!(await p.$('#res[open]')), 'the old finished day was not resumed'); eq(await p.$$eval('#lock', e => e.length), 1); assert(!(await p.$eval('#notice', e => e.hidden))); eq(await p.textContent('#notice'), T.savedOld);
      const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('alembic.save'))); assert(!saved || saved.v === SAVE_VERSION); await p.ctx.close();
    });
    await atest("another day's save is ignored", async () => {
      const p = await page(1366, 768, { init: `localStorage.setItem('alembic.save', JSON.stringify({ v: ${SAVE_VERSION}, date: '2020-01-01', phase: 'end', pick: 'T0', guessRight: true, plugs: [], runs: 1, failed: 0, solved: true, plugsUsed: 1, history: [], done: { score: 100, s1: 30, s2: 70, perfect: true } }))` });
      await open(p, monday); assert(!(await p.$('#res[open]'))); eq(await p.$$eval('#lock', e => e.length), 1); await p.ctx.close();
    });
    await atest('the account result shows the finished day on another device, with the share card and no replay; finishing here sends the result to the account', async () => {
      const d = thursday, rec = { score: 85, guessRight: true, solved: true, corks: 3, best: 2, runs: 2 };
      const stub = `const R = ${JSON.stringify({ [d.date]: rec })}; window.__sent = []; Object.defineProperty(window, 'AlembicAccount', { configurable: true, get() { return { mountAccountChip() {}, onAccountResults() {}, loadResults: () => (window.__remote ? R : {}), finishDay: (date, r, text) => window.__sent.push({ date, r, text }) }; }, set() {} });`;
      let p = await page(1366, 768, { init: stub + 'window.__remote = true;' }); await open(p, d); await p.waitForSelector('#res[open]');
      const share = await p.textContent('#shareTxt'); eq(share, T.share({ perfect: false, guessRight: true, solved: true, corks: 3, best: 2, runs: 2 }, d.date, d.number)); eq(await p.textContent('#resHead'), '85 / 100');
      eq(await p.textContent('#resLine'), `Solved on the second run with ${T.plural(3, 'cork')}. The chemist's best was 2.`.replace('3 corks', '3 corks')); await p.click('#resClose'); eq(await p.$$eval('#board .hit, #lock, #go', e => e.length), 0, 'no replay'); await p.ctx.close();
      p = await page(1366, 768, { init: stub }); await open(p, d); await toStep2(p, d); await cork(p, way(d)); await p.click('#go'); await p.click('#skip'); await p.waitForSelector('#res[open]');
      const sent = await p.evaluate(() => window.__sent); eq(sent.length, 1); eq(sent[0].date, d.date); eq(sent[0].r, { score: 100, guessRight: true, solved: true, corks: d.best, best: d.best, runs: 1 }); eq(sent[0].text, await p.textContent('#shareTxt')); await p.ctx.close();
    });
  }

  if (run('idle')) {
    await atest('doing nothing loses on every weekday: Open the tap stays off with no cork, and the idle run never solves', async () => {
      for (let k = 0; k < 7; k++) { const d = D.find(x => dowOf(x) === (k + 1) % 7), p = await page(1366, 768); await open(p, d); await toStep2(p, d, E.terraces(d.board)[0]);
        eq(await p.isDisabled('#go'), true, d.date); assert(!E.meetsGoal(d.board, [], d.goal)); await p.ctx.close(); }
    });
  }
  if (run('campaign')) {
    await atest('e2e: a seeded Sunday plays from the first tap to the end card (guess, run, corks, run, share card)', async () => {
      const d = sunday, p = await page(1366, 768, { seen: false }); await open(p, d); await p.waitForSelector('#tut[open]'); await p.keyboard.press('Escape');
      await pickFlask(p, answer(d)); await p.click('#lock'); await p.waitForSelector('#skip'); await p.click('#skip'); await p.waitForSelector('#toS2'); await p.click('#toS2');
      await cork(p, way(d)); await p.click('#go'); await p.click('#skip'); await p.waitForSelector('#res[open]');
      const share = await p.textContent('#shareTxt'); assert(share.startsWith(`Alembic #${d.number} · Sun`), share); assert(share.endsWith('⚗️⚗️⚗️ Perfect\n' + T.ADDRESS), share); eq(share.split('\n').length, 5);
      eq(await p.textContent('#resHead'), 'Perfect'); await p.reload(); await p.waitForSelector('#res[open]'); eq(await p.textContent('#shareTxt'), share); assert(!p.errs.length, p.errs.join('; ')); await p.ctx.close();
    });
    await atest('every weekday plays through to a solved end card with the chemist\'s best', async () => {
      for (let k = 0; k < 7; k++) { const d = D.slice(0, 14).find(x => dowOf(x) === (k + 1) % 7), p = await page(1366, 768); await open(p, d); await toStep2(p, d, E.terraces(d.board)[0]); await cork(p, way(d)); await p.click('#go'); await p.click('#skip'); await p.waitForSelector('#res[open]');
        assert((await p.textContent('#shareTxt')).includes('#' + d.number), d.date); assert(!p.errs.length, d.date + p.errs.join('; ')); await p.ctx.close(); }
    });
  }
  await browser.close(); server.close(); done('browser tests');
})();
