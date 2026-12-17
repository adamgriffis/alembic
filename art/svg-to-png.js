// Rasterises an SVG to square PNGs with the Playwright Chromium (CHROMIUM_PATH, default /opt/pw-browsers/chromium).
// Usage: node art/svg-to-png.js in.svg out-prefix 16 32 48  -> out-prefix-16.png ...
const { chromium } = require('playwright'), fs = require('fs');
(async () => {
  const [src, prefix, ...sizes] = process.argv.slice(2), svg = fs.readFileSync(src, 'utf8');
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const n of sizes.map(Number)) {
    const p = await b.newPage({ viewport: { width: n, height: n }, deviceScaleFactor: 1 });
    await p.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${n}" height="${n}" `)}</body></html>`);
    await p.screenshot({ path: `${prefix}-${n}.png`, omitBackground: true }); await p.close();
  }
  await b.close();
})();
