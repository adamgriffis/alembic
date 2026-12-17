// The built page must not carry any day's puzzle, and the repo must not name a model.
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { test, done, assert, days } = require('./lib.js');
const root = path.join(__dirname, '..');
execSync('node scripts/build.js', { cwd: root, stdio: 'ignore' });
const html = fs.readFileSync(path.join(root, 'dist/index.html'), 'utf8');
test('the built page holds no day of the puzzle stock', () => {
  for (const d of days()) { assert(!html.includes('"date":"' + d.date + '"'), d.date + ' is in the page'); assert(!html.includes(JSON.stringify(d.board.nodes)), 'board of ' + d.date); }
  assert(html.includes('/api/day') && html.includes('/account.js'));
});
test('the built page has no day picker, review controls or timer', () => { assert(!/data-day=|Mockup|day buttons/.test(html)); assert(!/\btimer\b|\bstopwatch\b/i.test(html.replace(/<style[\s\S]*?<\/style>/, '').replace(/no timer/gi, ''))); });
test('the account bundle, icons, manifest and art are served beside the page', () => {
  for (const f of ['account.js', 'manifest.webmanifest', 'favicon.svg', 'icon-512.png', 'share-card.jpg', 'art/cork.png', 'art/shelf.jpg', 'art/carboy.png', 'art/trough.jpg', 'art/tag.png', 'art/bg-portrait.jpg', 'art/bg-landscape.jpg']) assert(fs.existsSync(path.join(root, 'dist', f)), f + ' missing');
});
test('every image the page names is in the build', () => {
  for (const m of html.matchAll(/(?:href|src)="(\/[^"]+\.(?:png|jpg|svg|webp))"/g)) assert(fs.existsSync(path.join(root, 'dist', m[1])), m[1]);
  for (const m of html.matchAll(/A\('([^']+\.(?:png|jpg|webp))'\)/g)) assert(fs.existsSync(path.join(root, 'dist/art', m[1])), m[1]);
  for (const m of html.matchAll(/url\((\/art\/[^)]+)\)/g)) assert(fs.existsSync(path.join(root, 'dist', m[1])), m[1]);
});
test('no model name appears anywhere in the repo files', () => {
  const files = execSync('git ls-files -co --exclude-standard', { cwd: root }).toString().split('\n').filter(f => f && fs.existsSync(path.join(root, f)) && !/\.(png|jpg|webp|svg|ico|lock)$|package-lock/.test(f) && !f.startsWith('data/') && !f.startsWith('tests/'));
  for (const f of files) { const t = fs.readFileSync(path.join(root, f), 'utf8'); assert(!/\b(claude|opus|sonnet|haiku|anthropic)\b/i.test(t), 'model name in ' + f); }
});
done('build checks');
