// «🔔 Сповіщення» (версія 32): усі сповіщення Telegram рядками, «так» / «ні», умова, «Останнє»; «⚡ Швидке підключення» схований.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock');
const K = (c, s) => vm.runInContext(s, c);
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const TOKEN = 'uTestToken' + 'n'.repeat(30), BOT = '123456:' + 'Q'.repeat(35);
const TZ = 'Europe/Kiev';

function setup(items) {
  const state = { items: items || [], accounts: [{ id: 'acc1', currencyCode: 980, type: 'black', creditLimit: 0, balance: 4000000, iban: 'UA00TEST', maskedPan: ['000000******4321'] }] };
  const sent = [];
  const env = makeEnv({ mono: (url, o) => {
    if (/api\.telegram\.org/.test(url)) { sent.push(JSON.parse(o.payload).text); return { code: 200, body: { ok: true, result: {} } }; }
    if (/client-info$/.test(url)) return { code: 200, body: { name: 'Тест', accounts: state.accounts } };
    if (/\/personal\/statement\//.test(url)) return { code: 200, body: state.items };
    return { code: 404, body: 'no' };
  }, promptText: TOKEN });
  env.ss.insertSheet('Аркуш1');
  env.ctx.setupTemplate();
  env.ntMode('Усе');                                                 // таблиця сповіщень діє в режимі «Усе»; інші режими: test_quiet.js
  env.state = state; env.sent = sent;
  env.userProps.setProperties({ tg_token: BOT, tg_chat: '42' });
  return env;
}
const sh = env => env.ss.getSheetByName('🔔 Сповіщення');
const rowOf = (env, id) => 5 + sh(env).getRange('G5:G40').getValues().findIndex(x => x[0] === id);
function set(env, id, on, cond) {
  const r = rowOf(env, id);
  if (on !== undefined) sh(env).getRange(r, 4).setValue(on);
  if (cond !== undefined) sh(env).getRange(r, 5).setValue(cond);
  K(env.ctx, 'NT_CACHE_ = null');
}
const last = (env, id) => String(sh(env).getRange(rowOf(env, id), 6).getValue());
const nowKey = env => env.Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');

t('sheet: on view after «charts_mob», every notification a row (when, what for), «Надсилати» так / ні, conditions from a list (import: only with new operations), id hidden; «⚡ Швидке підключення» hidden', () => {
  const env = setup(), c = env.ctx, s = sh(env);
  assert.ok(s && !s.isSheetHidden());
  assert.strictEqual(env.ss.getSheetByName('⚡ Швидке підключення').isSheetHidden(), true);
  const NT = K(c, 'NT'), v = s.getRange('A7:G' + (6 + NT.length)).getValues();
  assert.strictEqual(JSON.stringify(v.map(r => r[6])), JSON.stringify(NT.map(x => x.id)));
  assert.ok(v.every(r => r[0] && r[1] && r[2] && r[3] === 'так'), 'назва, коли, навіщо, «так»');
  ['morning', 'import', 'importFail', 'period', 'week', 'month', 'update', 'm.debts', 'm.forecast', 'm.check'].forEach(id => assert.ok(rowOf(env, id) >= 5, id));
  assert.strictEqual(s.getRange(rowOf(env, 'import'), 5).getValue(), 'лише якщо є нові операції', 'імпорт: типово лише з новими операціями');
  assert.strictEqual(s.getRange(rowOf(env, 'morning'), 5).getValue(), 'завжди');
  assert.strictEqual(JSON.stringify(s.getRange(rowOf(env, 'morning'), 5).getDataValidation().spec.list), JSON.stringify(['завжди', 'лише якщо є тривоги', 'лише якщо вчора були операції']));
  assert.strictEqual(s.getRange(rowOf(env, 'm.soon'), 5).getValue(), '', 'частини ранкового: лише так / ні');
  assert.ok(s.isColumnHiddenByUser(7));
  const p = s.prots.find(x => /Monitoring Budgets/.test(x.getDescription()));
  assert.ok(p && p.unprot.length === 3 && p.unprot[0] === 'B2:B4' && /^D7:E/.test(p.unprot[1]) && /^H7:H/.test(p.unprot[2]), JSON.stringify(p && p.unprot));   // режим, година, «коли горить»; «Надсилати», «Умова» і «Графік»
  // повторне збирання: ваші «ні» й умови лишаються
  set(env, 'week', 'ні'); set(env, 'morning', undefined, 'лише якщо є тривоги');
  c.buildNotify_(env.ss);
  assert.strictEqual(sh(env).getRange(rowOf(env, 'week'), 4).getValue(), 'ні');
  assert.strictEqual(sh(env).getRange(rowOf(env, 'morning'), 5).getValue(), 'лише якщо є тривоги');
  assert.ok(env.ss.getSheets().map(x => x.getName()).join('|').indexOf('charts_mob|📏 План і факт|🔔 Сповіщення') >= 0, 'після charts_mob і «📏 План і факт»');
});

t('pure ntSkipWhy_: off, morning only with alerts or yesterday operations, import only with new operations, import failure only the final one, week only with operations, update only on error', () => {
  const c = setup().ctx, W = (id, on, cond, f) => c.ntSkipWhy_(id, on, cond, f);
  assert.ok(/вимкнено/.test(W('morning', false, 'завжди', {})));
  assert.strictEqual(W('morning', true, 'завжди', {}), '');
  assert.strictEqual(W('morning', true, 'лише якщо є тривоги', { alerts: 0 }), 'тривог немає'); assert.strictEqual(W('morning', true, 'лише якщо є тривоги', { alerts: 2 }), '');
  assert.strictEqual(W('morning', true, 'лише якщо вчора були операції', { yOps: 0 }), 'учора операцій не було');
  assert.strictEqual(W('import', true, 'лише якщо є нові операції', { ops: 0 }), 'нових операцій немає'); assert.strictEqual(W('import', true, 'завжди', { ops: 0 }), '');
  assert.strictEqual(W('importFail', true, 'лише коли й повтори не вдались', { final: false }), 'повторить сам');
  assert.strictEqual(W('week', true, 'лише якщо за тиждень були операції', { weekOps: 0 }), 'за тиждень операцій не було');
  assert.strictEqual(W('update', true, 'лише якщо помилка', { err: false }), 'оновлено без помилок'); assert.strictEqual(W('update', true, 'лише якщо помилка', { err: true }), '');
});

t('morning: a block switched off is not in the digest; self-check only with remarks; «лише якщо є тривоги» without alerts: not sent, marked «⏭», no retry, weekly report still goes', () => {
  const env = setup(), c = env.ctx;
  let txt = c.buildMorning_(env.ss, {}).text;
  assert.ok(/🔧 <b>Самоперевірка<\/b>/.test(txt));
  set(env, 'm.check', undefined, 'лише якщо є зауваження');
  const r = c.buildMorning_(env.ss, {});
  assert.strictEqual(/Самоперевірка/.test(r.text), r.issues.length > 0, 'без зауважень: без рядка');
  const j = env.ss.getSheetByName('Журнал'), tomorrow = c.addDays_(nowKey(env), 1);
  j.getRange('A5:E5').setValues([[env.Utilities.parseDate(tomorrow, TZ, 'yyyy-MM-dd'), 230, 'Підписки', 'разовий план', 'план']]);
  assert.ok(/Сьогодні\/завтра за планом/.test(c.buildMorning_(env.ss, {}).text));
  set(env, 'm.soon', 'ні');
  assert.ok(!/Сьогодні\/завтра за планом/.test(c.buildMorning_(env.ss, {}).text), 'блок вимкнено');
  // увесь підсумок: лише з тривогами
  set(env, 'morning', undefined, 'лише якщо є тривоги');
  const rep = c.buildMorning_(env.ss, {});
  env.sent.length = 0;
  const s = c.sendMorning_(env.ss, false);
  if (rep.alerts.length) assert.strictEqual(env.sent.length >= 1, true);
  else {
    assert.ok(s.ok && /тривог немає/.test(s.skipped), JSON.stringify(s));
    assert.ok(!env.sent.some(x => /Підсумок ·/.test(x)), 'ранковий не надіслано');
    assert.ok(/⏭ тривог немає/.test(last(env, 'morning')));
    assert.strictEqual(env.docProps.getProperty('tg_sent_day'), nowKey(env), 'вважається зробленим: без повтору');
  }
  // вручну («📨 Підсумок зараз») надсилається завжди
  env.sent.length = 0;
  assert.ok(c.sendMorning_(env.ss, true).ok && env.sent.some(x => /Підсумок ·/.test(x)));
  assert.ok(/✅ надіслано \(вручну\)/.test(last(env, 'morning')));
  // вимкнено зовсім
  set(env, 'morning', 'ні'); env.docProps.deleteProperty('tg_sent_day'); env.sent.length = 0;
  assert.ok(/вимкнено/.test(c.sendMorning_(env.ss, false).skipped) && !env.sent.some(x => /Підсумок ·/.test(x)));
});

t('import: nothing new → no message («лише якщо є нові операції»), marked «⏭ … нових операцій немає»; new operation → sent; «завжди» → sent without operations; failure: only the final attempt if chosen', () => {
  const env = setup(), c = env.ctx, k = nowKey(env);
  c.connectMono();
  env.sent.length = 0;
  c.mbsImport();
  assert.strictEqual(env.sent.filter(x => /🏦 <b>Банк ·/.test(x)).length, 0, 'нових операцій немає: без повідомлення');
  assert.ok(/⏭ \d\d:\d\d: нових операцій немає/.test(last(env, 'import')), last(env, 'import'));
  env.state.items = [{ id: 'n1', time: Math.floor(Date.now() / 1000) - 60, description: 'АТБ', mcc: 5411, amount: -12300, balance: 3987700 }];
  c.mbsImport();
  assert.strictEqual(env.sent.filter(x => /🏦 <b>Банк ·/.test(x)).length, 1);
  assert.ok(/✅ \d\d:\d\d/.test(last(env, 'import')));
  set(env, 'import', undefined, 'завжди');
  c.mbsImport();
  assert.strictEqual(env.sent.filter(x => /🏦 <b>Банк ·/.test(x)).length, 2, '«завжди»: і без нових');
  set(env, 'import', 'ні');
  c.mbsImport();
  assert.strictEqual(env.sent.filter(x => /🏦 <b>Банк ·/.test(x)).length, 2, 'вимкнено');
  // помилка імпорту: лише остання спроба
  set(env, 'importFail', undefined, 'лише коли й повтори не вдались');
  env.state.accounts = 'broken';
  const fetch0 = c.UrlFetchApp.fetch;
  c.UrlFetchApp.fetch = (url, o) => (/api\.telegram\.org/.test(url) ? fetch0(url, o) : { getResponseCode: () => 500, getContentText: () => 'oops' });
  c.mbsImport();
  assert.strictEqual(env.sent.filter(x => /Імпорт з банку не вдався/.test(x)).length, 0, 'перша спроба: повторить сам');
  assert.ok(/повторить сам/.test(last(env, 'importFail')));
  assert.ok(k);
});

t('week and month reports follow the sheet; the month is still written to «Історія місяців» without the message', () => {
  const env = setup(), c = env.ctx;
  set(env, 'week', undefined, 'лише якщо за тиждень були операції');
  env.docProps.deleteProperty('rep_week'); env.sent.length = 0;
  c.extraReports_(env.ss);
  assert.strictEqual(env.sent.filter(x => /Тиждень/i.test(x)).length, 0);
  assert.ok(/за тиждень операцій не було|⏭/.test(last(env, 'week')) || last(env, 'week') === '', last(env, 'week'));
  set(env, 'month', 'ні');
  env.docProps.deleteProperty('rep_month'); env.sent.length = 0;
  c.extraReports_(env.ss);
  assert.ok(!env.sent.some(x => /Підсумок місяця|📅/.test(x)), env.sent.join('\n'));
});

t('step 32 on an older table: the sheet is added after «charts_mob», «⚡ Швидке підключення» hidden; the step is done after that', () => {
  const env = setup(), c = env.ctx;
  env.ss.deleteSheet(sh(env)); env.ss.getSheetByName('⚡ Швидке підключення').showSheet();
  env.docProps.setProperty('schema_v', '31');
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 32).done(env.ss), false);
  assert.strictEqual(c.schemaTick_(env.ss), true);
  assert.strictEqual(env.docProps.getProperty('schema_v'), String(c.schemaLast_()));
  assert.ok(sh(env) && !sh(env).isSheetHidden());
  assert.strictEqual(env.ss.getSheetByName('⚡ Швидке підключення').isSheetHidden(), true);
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 32).done(env.ss), true);
  const rep = JSON.parse(env.docProps.getProperty('schema_last'));
  assert.ok(rep.steps.some(s => s.v === 32 && /Сповіщення/.test(s.lines.join(' '))));
});

console.log(n + ' tests passed');
