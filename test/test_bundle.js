// «Весь код одним файлом» для Apps Script: той самий результат, що й файли окремо (можна вставити в Code.gs без GitHub Actions).
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const { makeEnv } = require('./gasmock');
const { codeFile } = require('../tools/bundle');
const ROOT = path.join(__dirname, '..');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };

t('one file builds the same template as separate files', () => {
  const code = codeFile();
  assert.ok(code.indexOf('monitoring-budgets-template') > 0, 'мітка шаблону в коді (її шукає ci/guard.js)');
  const a = makeEnv({ code }), b = makeEnv();
  [a, b].forEach(e => { e.ss.insertSheet('Аркуш1'); e.ctx.setupTemplate(); });
  const shape = e => JSON.stringify(e.ss.getSheets().map(s => [s.getName(), Array.from(s.cells.values()).filter(x => x.f).length]));
  assert.strictEqual(shape(a), shape(b));
  assert.strictEqual(a.triggers.length, b.triggers.length);
});

t('the file for people: no modules the author is still trying (no row, no tick in the panel, no line in «Стан таблиці», no request); the rest of the code is the same', () => {
  assert.ok(/function forPeople/.test(fs.readFileSync(path.join(ROOT, 'tools', 'bundle.js'), 'utf8')), 'tools/bundle.js старий: git add tools && git commit --amend --no-edit');
  const code = codeFile(), order = JSON.parse(fs.readFileSync(path.join(ROOT, '.clasp.json'), 'utf8')).filePushOrder, own = 'const TRIAL_MODS = true;';
  const repo = order.map(f => '// ===== ' + f + ' =====\n' + fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  assert.strictEqual(repo.split(own).length, 2, 'рядок TRIAL_MODS у коді один');
  assert.strictEqual(code.slice(code.indexOf('// ===== ')), repo.replace(own, own.replace('true', 'false')), 'інших відмін немає');
  const sent = [], TZ = 'Europe/Kiev', env = makeEnv({ code, noSnapshot: true, promptText: 'uTestToken' + 'x'.repeat(30), mono: url => {
    sent.push(url);
    if (/client-info$/.test(url)) return { code: 200, body: { accounts: [{ id: 'acc1', currencyCode: 980, type: 'black', creditLimit: 0, balance: 900000, iban: 'UA00TEST', maskedPan: ['000000******4321'] }] } };
    if (/\/personal\/statement\//.test(url)) return { code: 200, body: [{ id: 'm1', time: Math.floor(Date.now() / 1000) - 60, description: 'АТБ', mcc: 5411, amount: -12000, balance: 888000 }] };
    return { code: 404, body: 'no' };
  } }), mine = makeEnv(), c = env.ctx, K = (e, s) => vm.runInContext(s, e.ctx);
  [env, mine].forEach(e => { e.ss.insertSheet('Аркуш1'); e.ctx.setupTemplate(); });
  const ids = e => K(e, 'MODS').map(m => m.id), extra = ids(mine).filter(id => ids(env).indexOf(id) < 0);
  assert.strictEqual(extra.join(), 'receipts');
  assert.strictEqual(ids(mine).slice(0, ids(env).length).join(), ids(env).join(), 'модулі на пробі стоять останніми: рядки блоку не зсуваються');
  assert.ok(c.cnState().mods.every(m => extra.indexOf(m.id) < 0) && extra.every(id => c.modOn_(id) === false));
  const first = K(env, 'MOD_FIRST'), rows = env.ss.getSheetByName('Налаштування').getRange(first, 1, ids(mine).length, 1).getValues().map(r => String(r[0]));
  assert.ok(rows[ids(env).length - 1] && !rows[ids(env).length], 'рядка модуля немає');
  assert.throws(() => c.cnModule('receipts', true), /Невідомий модуль/);
  c.connectMono();
  assert.ok(c.mbsImport());
  assert.ok(sent.length > 0 && sent.every(u => /api\.monobank\.ua/.test(u)), sent.join(' '));
  assert.strictEqual(c.rctLine_(env.ss), '');
});

console.log(n + ' tests passed');
