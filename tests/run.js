// npm test: text, engine, data and server tests, then the build and browser tests. Under two minutes. Long simulations are in test:slow.
const { spawnSync } = require('child_process'), path = require('path');
const run = (f, env = {}) => { const r = spawnSync('node', [path.join(__dirname, f)], { stdio: 'inherit', env: { ...process.env, ...env } }); return r.status === 0; };
let ok = true;
ok = run('text.test.js') && ok;
ok = run('engine.test.js') && ok;
ok = run('data.test.js') && ok;
ok = run('server.test.js') && ok;
ok = run('art.test.js') && ok;
ok = run('layout.test.js') && ok;
if (!process.env.SKIP_BROWSER) { ok = run('build-check.js') && ok; ok = run('browser.js') && ok; }
process.exit(ok ? 0 : 1);
