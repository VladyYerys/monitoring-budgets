// Перекидання для грейсу (версія 0.5.18, крок 42): переказ з кредитних коштів на свою картку й назад на ту саму картку. Дані вигадані.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const K = (c, s) => vm.runInContext(s, c);
const TOKEN = 'uTestToken' + 'x'.repeat(30);
const OWN = 'Переказ між своїми рахунками', RED = '↔ Переказ (уточніть)', FEE = 'Комісії й відсотки банку', MARK = '💳 грейс: з ліміту на свою картку й назад';

function nowKey(env, d) { return env.Utilities.formatDate(new Date(Date.now() + (d || 0) * 86400000), 'Europe/Kiev', 'yyyy-MM-dd'); }
function sec(env, key, hhmm) { return Math.floor(env.Utilities.parseDate(key + ' ' + hhmm + ':00', 'Europe/Kiev', 'yyyy-MM-dd HH:mm:ss').getTime() / 1000); }
function setup() {
  const state = { items: [], accounts: [{ id: 'acc1', currencyCode: 980, type: 'platinum', creditLimit: 10000000, balance: 0, iban: 'UA00TEST', maskedPan: ['000000******4321'] }] };
  const env = makeEnv({ mono: (url) => {
    if (/client-info$/.test(url)) return { code: 200, body: { name: 'Тест', accounts: state.accounts } };
    if (/\/personal\/statement\//.test(url)) return { code: 200, body: state.items };
    return { code: 404, body: 'no' };
  }, promptText: TOKEN });
  env.ss.insertSheet('Аркуш1');
  env.ctx.setupTemplate();
  env.state = state;
  return env;
}
/** Операції дня з балансом після кожної (комісія входить у суму, як у Mono). [опис, сума ₴, комісія ₴] */
function ops(env, key, list, start) {
  let bal = start === undefined ? -6000000 : start, i = 0;
  return list.map(x => {
    const amt = Math.round(x[1] * 100), fee = Math.round((x[2] || 0) * 100);
    bal += amt;
    return { id: 'g' + (++i) + key, time: sec(env, key, '09:' + String(10 + i).padStart(2, '0')), description: x[0], mcc: 4829, amount: amt, balance: bal, commissionRate: fee };
  });
}
const noRule = env => {                                                          // у вашій таблиці правила «з білої картки» немає
  const sh = env.ss.getSheetByName('Правила'), v = sh.getRange('B5:B204').getValues();
  v.forEach((r, i) => { if (/з білої картки/.test(String(r[0]))) sh.getRange(5 + i, 1).setValue('ні'); });
};
const gracePlan = (env, d, amt) => {
  const j = env.ss.getSheetByName('Журнал'), key = nowKey(env, d), ym = key.slice(5, 7) + '.' + key.slice(0, 4);
  j.getRange('A5:E5').setValues([[env.Utilities.parseDate(key, 'Europe/Kiev', 'yyyy-MM-dd'), amt, FEE, '[Регулярний] Комісія за грейс: ' + ym, '🔁 план регулярний']]);
  return '[Регулярний] Комісія за грейс: ' + ym;
};

t('пари: ±1 % суми (не менше 1 ₴), ±1 день, спершу найближчі за сумою; решта без пари', () => {
  const c = setup().ctx, k = '2026-12-01';
  const outs = [{ id: 'a', key: k, abs: 9400 }, { id: 'b', key: k, abs: 18000 }, { id: 'c', key: k, abs: 26000 }, { id: 'd', key: k, abs: 5000 }];
  const ins = [{ id: 'x', key: k, abs: 26000 }, { id: 'y', key: k, abs: 9455 }, { id: 'z', key: '2026-12-02', abs: 18000 }, { id: 'w', key: k, abs: 5100 }];
  const p = c.graceTripPairs_(outs, ins).map(x => x[0].id + x[1].id).sort();
  assert.strictEqual(p.join(), 'a' + 'y,bz,cx', '5 000 і 5 100: 2 %, не пара');
  assert.strictEqual(c.graceTripPairs_([{ id: 'a', key: k, abs: 22000 }], [{ id: 'x', key: '2026-12-03', abs: 22000 }]).length, 0, '2 дні: не пара');
  assert.strictEqual(c.graceTripPairs_([{ id: 'a', key: k, abs: 50 }], [{ id: 'x', key: k, abs: 50.9 }]).length, 1, 'дрібна сума: до 1 ₴');
  assert.ok(K(c, 'OWN_CARD_RE').test('З Білої картки') && K(c, 'OWN_CARD_RE').test('На чорну картку') && !K(c, 'OWN_CARD_RE').test('Переказ на картку'));
});

t('імпорт: три перекидання через Білу картку стають «між своїми» (факт), комісії закривають план «Комісія за грейс»; переказ без комісії лишається червоним', () => {
  const env = setup(), c = env.ctx, today = nowKey(env);
  noRule(env);
  const plan = gracePlan(env, 20, 1700);
  env.state.items = ops(env, today, [['Переказ на картку', -9729, 329], ['З Білої картки', 9455], ['Переказ на картку', -18630, 630], ['З Білої картки', 18000],
    ['Переказ на картку', -26910, 910], ['З Білої картки', 26000], ['Переказ на картку', -500, 0]]);
  env.state.accounts[0].balance = env.state.items[env.state.items.length - 1].balance;
  c.connectMono();
  const r = c.importBank_(env.ss);
  const rows = c.readJournal_(env.ss).filter(o => !o.blank), by = id => rows.find(o => o.bank[0] === id);
  ['g1', 'g2', 'g4', 'g3', 'g6', 'g5'].map(x => x + today).forEach(id => {
    const o = by(id);
    assert.strictEqual(JSON.stringify([o.c, o.e, o.d.indexOf(MARK) > 0]), JSON.stringify([OWN, '✅ факт', true]), id + ': ' + o.d);
  });
  assert.strictEqual(by('g1' + today).b, 9400); assert.strictEqual(by('g2' + today).b, 9455);
  const fees = ['g1', 'g3', 'g5'].map(x => by(x + today + '#fee'));
  assert.strictEqual(fees.map(o => o.b).join(), '329,630,910');
  assert.ok(fees.every(o => o.c === FEE && o.d.indexOf(plan + ' · Комісія') === 0 && o.d.indexOf(MARK) > 0), fees.map(o => o.d).join(' | '));
  const p = rows.find(o => o.d.indexOf(plan) === 0 && o.e === '☑ план виконано');
  assert.ok(p, 'план виконано');
  assert.strictEqual(p.d, c.doneNote_(plan, today, 1869));
  assert.strictEqual(by('g7' + today).c, RED, 'переказ власних грошей без комісії: як і раніше, уточнити');
  assert.ok(r.planDone.some(x => /«Комісія за грейс»/.test(x) && /1 869/.test(x)), JSON.stringify(r.planDone));
});

t('уже в журналі червоними (до версії 0.5.18): крок 42 ставить нову L і розбирає їх; план далеко (за 2 місяці) не закривається', () => {
  const env = setup(), c = env.ctx, today = nowKey(env), j = env.ss.getSheetByName('Журнал');
  noRule(env);
  const plan = gracePlan(env, 61, 1915);
  const old = '=IF(AH{r}="","",IF(OR(AG{r}="основна картка",AG{r}=""),AH{r},0))';
  [5, 3004].forEach(r => j.getRange(r, 12).setFormula(old.split('{r}').join(String(r))));   // стара формула L: перекидання не чіпаємо
  assert.strictEqual(c.graceReady_(env.ss), false);
  env.state.items = ops(env, today, [['Переказ на картку', -18630, 630], ['З Білої картки', 18000]]);
  env.state.accounts[0].balance = env.state.items[1].balance;
  c.connectMono(); c.importBank_(env.ss);
  let rows = c.readJournal_(env.ss).filter(o => !o.blank);
  const by = id => c.readJournal_(env.ss).find(o => o.bank[0] === id);
  assert.strictEqual(by('g1' + today).c, RED); assert.strictEqual(by('g2' + today).c, RED);
  env.docProps.setProperty('schema_v', '41');
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 42).done(env.ss), false);
  assert.strictEqual(c.schemaTick_(env.ss), true);
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 42).done(env.ss), true);
  assert.ok(/C5="Переказ між своїми рахунками",Y5<>""\),.*\),IF\(OR\(AG5=.*N\(AA5\)/.test(j.getRange(5, 12).getFormula()), j.getRange(5, 12).getFormula());   // з 0.5.19 (крок 44) і решта рядків з банку
  assert.strictEqual(j.getRange(5, 12).getFormula(), c.rowF_(K(c, 'journalFormulas_()').L, 5));
  ['g1', 'g2'].forEach(x => { const o = by(x + today); assert.strictEqual(JSON.stringify([o.c, o.e, o.d.indexOf(MARK) > 0]), JSON.stringify([OWN, '✅ факт', true])); });
  const fee = by('g1' + today + '#fee');
  assert.ok(fee.d.indexOf(MARK) > 0 && fee.d.indexOf('[Регулярний]') !== 0, 'план за 61 день: не цього перекидання');
  rows = c.readJournal_(env.ss).filter(o => !o.blank);
  assert.ok(!rows.some(o => o.d.indexOf(plan) === 0 && o.e === '☑ план виконано'), 'далекий план не виконано');
});

t('надходження зі своєї картки прийшло наступним імпортом: пара з уже записаним переказом; позначене двічі не рахується', () => {
  const env = setup(), c = env.ctx, today = nowKey(env);
  const plan = gracePlan(env, 3, 1000);
  const all = ops(env, today, [['Переказ на картку', -10350, 350], ['На чорну картку', 10000], ['Переказ на картку', -10350, 350]]);
  all[1].description = 'З Білої картки';
  env.state.items = [all[0]];
  env.state.accounts[0].balance = all[0].balance;
  c.connectMono(); c.importBank_(env.ss);
  const by = id => c.readJournal_(env.ss).find(o => o.bank[0] === id);
  assert.strictEqual(by('g1' + today).c, RED, 'поки пари немає: червоний');
  env.state.items = all;
  env.state.accounts[0].balance = all[2].balance;
  c.importBank_(env.ss);
  assert.strictEqual(by('g1' + today).c, OWN); assert.strictEqual(by('g2' + today).c, OWN);
  assert.strictEqual(by('g3' + today).c, RED, 'друге «Переказ на картку» без свого надходження: червоне');
  const p = c.readJournal_(env.ss).find(o => o.d.indexOf(plan) === 0 && o.e === '☑ план виконано');
  assert.ok(p && p.d === c.doneNote_(plan, today, 350), p && p.d);
  assert.ok(by('g3' + today + '#fee').d.indexOf(MARK) < 0);
});

console.log(n + ' tests passed');
