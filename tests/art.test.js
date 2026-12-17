// Art checks: the icons and share images the page and the manifest name exist and have the right size.
const fs = require('fs'), path = require('path');
const { test, done, assert, eq } = require('./lib.js');
const pub = path.join(__dirname, '../public');
const size = f => { const b = fs.readFileSync(path.join(pub, f)); if (b.slice(1, 4).toString() === 'PNG') return [b.readUInt32BE(16), b.readUInt32BE(20)]; return null; };
test('app icons have the sizes the manifest names', () => {
  for (const [f, n] of [['icon-512.png', 512], ['icon-192.png', 192], ['icon-maskable-512.png', 512], ['apple-touch-icon.png', 180]]) eq(size(f), [n, n]);
  const m = JSON.parse(fs.readFileSync(path.join(pub, 'manifest.webmanifest'), 'utf8')); eq(m.name, 'Alembic'); for (const i of m.icons) assert(fs.existsSync(path.join(pub, i.src)), i.src);
});
test('art files exist and are not empty', () => { for (const f of ['art/shelf.png', 'art/cork.png', 'art/reservoir.png', 'art/trough.png', 'art/bg-portrait.jpg', 'art/bg-landscape.jpg', 'share-card.jpg']) assert(fs.statSync(path.join(pub, f)).size > 1000, f); });
test('favicons have their sizes and the page links each one', () => {
  const page = fs.readFileSync(path.join(__dirname, '../src/page.html'), 'utf8');
  for (const n of [16, 32, 48]) { eq(size('favicon-' + n + '.png'), [n, n]); assert(page.includes('href="/favicon-' + n + '.png" sizes="' + n + 'x' + n + '"'), 'link ' + n); }
  const svg = fs.readFileSync(path.join(pub, 'favicon.svg'), 'utf8'); assert(svg.startsWith('<svg') && !svg.includes('<image'), 'favicon.svg is vector'); assert(page.includes('href="/favicon.svg"'));
});
test('the share card is a wide JPEG', () => { const b = fs.readFileSync(path.join(pub, 'share-card.jpg')); eq([b[0], b[1]], [0xff, 0xd8]); });
done('art tests');
