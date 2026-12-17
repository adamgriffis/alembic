// Tiny test helpers shared by the test files.
let failed = 0, passed = 0;
exports.test = (name, fn) => { try { fn(); passed++; } catch (e) { failed++; console.log('FAIL', name, '\n  ', e && e.message || e); } };
exports.atest = async (name, fn) => { try { await fn(); passed++; } catch (e) { failed++; console.log('FAIL', name, '\n  ', e && e.message || e); } };
exports.done = label => { console.log(label + ':', passed, 'passed,', failed, 'failed'); process.exit(failed ? 1 : 0); };
exports.assert = (c, m) => { if (!c) throw new Error(m || 'assertion failed'); };
exports.eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || 'not equal') + ': ' + JSON.stringify(a) + ' vs ' + JSON.stringify(b)); };
exports.days = () => require('../data/days.json');
exports.groups = () => require('../data/groups.json');
