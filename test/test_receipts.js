// Модуль «🧾 Чеки» (60_Receipts.gs): що йде у Вареник і чого ніколи, примітки «🧾 …» їдуть за своєю операцією, вимкнення стирає, збій імпорту не заважає.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const K = (c, s) => vm.runInContext(s, c);
const KEY = 'vrk_' + 'k'.repeat(32), HOST = 'basket.vladyyerys.com', MONO = 'uTestToken' + 'x'.repeat(30), TZ = 'Europe/Kiev';

/** Порожній шаблон; state.answer(тіло, метод): відповідь Вареника; state.sent: усі запити до нього. */
function setup(prompts, opts) {
  const state = { sent: [], items: [], answer: () => ({ code: 200, body: { rows: [], saved: 0 } }) };
  const env = makeEnv(Object.assign({ promptText: prompts || [], noSnapshot: true, mono: (url, o) => {
    if (url.indexOf(HOST) >= 0) {
      const body = o.payload ? JSON.parse(o.payload) : null;
      state.sent.push({ url: url, method: o.method, key: o.headers['X-Varenyk-Key'], raw: o.payload || '', body: body });
      return state.answer(body, o.method);
    }
    if (/client-info$/.test(url)) return { code: 200, body: { accounts: [{ id: 'acc1', currencyCode: 980, type: 'black', creditLimit: 0, balance: 900000, iban: 'UA00TEST', maskedPan: ['000000******4321'] }] } };
    if (/\/personal\/statement\//.test(url)) return { code: 200, body: state.items };
    return { code: 404, body: 'no' };
  } }, opts || {}));
  env.ss.insertSheet('Аркуш1');
  env.ctx.setupTemplate();
  env.state = state;
  return env;
}
const today = env => env.Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
const ago = (env, d) => env.ctx.addDays_(today(env), -d);
const journal = env => env.ss.getSheetByName('Журнал');
const ua = key => key.slice(8, 10) + '.' + key.slice(5, 7) + '.' + key.slice(0, 4);
/** Рядок журналу з банку. x: { id, day (днів тому), amt (зі знаком банку), cat, desc, mcc, status, note, time } */
function put(env, row, x) {
  const j = journal(env), key = ago(env, x.day || 0), spend = x.amt < 0;
  j.getRange(row, 1, 1, 5).setValues([[env.Utilities.parseDate(key, TZ, 'yyyy-MM-dd'), spend ? -x.amt : -x.amt, x.cat || 'Продукти', x.note || '', x.status || '✅ факт']]);
  j.getRange(row, 25, 1, 6).setValues([[x.id, x.desc || 'Сільпо', x.amt, x.mcc === undefined ? 5411 : x.mcc, x.time === undefined ? ua(key) + ' 18:05' : x.time, 1000]]);
  j.getRange(row, 31).setValue(Date.now() - (x.day || 0) * 86400000);
}
const noteAt = (env, id) => {
  const j = journal(env), ids = j.getRange('Y5:Y200').getValues(), i = ids.findIndex(r => r[0] === id);
  return i < 0 ? null : j.getRange(5 + i, 2).getNote();
};
const goods = (body, count, groups) => ({ code: 200, body: { saved: body.purchases.length, rows: body.purchases.slice(0, count).map(p => ({ op: p.op, receipt: 'r1', count: 20, groups: groups || ["М'ясо і риба", 'Молочне, сири, яйця'] })) } });
const cell = env => { const i = K(env.ctx, 'MODS').findIndex(m => m.id === 'receipts'); return env.ss.getSheetByName('Налаштування').getRange(44 + i, 1, 1, 2).getValues()[0]; };

t('typically off: «ні» on «Налаштування», nothing goes to the network, the import does not mention it', () => {
  const env = setup([MONO]), c = env.ctx;
  assert.strictEqual(JSON.stringify(cell(env)), JSON.stringify(['🧾 Чеки', 'ні']));
  c.connectMono();
  env.state.items = [{ id: 'm1', time: Math.floor(Date.now() / 1000) - 60, description: 'АТБ', mcc: 5411, amount: -12000, balance: 888000 }];
  assert.ok(c.mbsImport());
  c.importNow();
  assert.strictEqual(env.state.sent.length, 0);
  assert.strictEqual(c.rctLine_(env.ss), '');
});

t('tick in the panel: asks for the key, «Скасувати» or not a key leaves the module off; the key lives only in user properties', () => {
  const env = setup([null, 'щось не те', KEY]), c = env.ctx;
  put(env, 10, { id: 'op-1', day: 2, amt: -314.2 });
  [1, 2].forEach(() => {
    const r = c.cnModule('receipts', true);
    assert.ok(/ключ не вписано/.test(r.lines[0]) && r.s.mods.find(m => m.id === 'receipts').on === false);
  });
  assert.strictEqual(cell(env)[1], 'ні');
  env.state.answer = body => goods(body, 1);
  const r = c.cnModule('receipts', true);
  assert.ok(/увімкнено ✓: 1 покупка, з чеком 1/.test(r.lines.join(' ')), r.lines.join(' '));
  assert.ok(c.modOn_('receipts') && cell(env)[1] === 'так');
  assert.strictEqual(env.userProps.getProperty('vrk_key'), KEY);
  assert.strictEqual(env.state.sent.length, 1); assert.strictEqual(env.state.sent[0].key, KEY);
  const all = env.ss.getSheets().flatMap(s => Array.from(s.cells.values()).map(x => String(x.v) + String(x.f))).concat(Object.values(env.docProps.getProperties()), env.calls.prompts.map(String));
  assert.ok(all.every(v => v.indexOf(KEY) < 0), 'ключа немає ні в клітинках, ні у властивостях таблиці');
});

t('only food from the bank goes out: date, sum, shop and a print of the number; no categories, comments, pending, plans, names of people', () => {
  const env = setup([KEY]), c = env.ctx;
  put(env, 10, { id: 'op-food', day: 1, amt: -314.2, desc: 'Сільпо', note: 'на день народження', time: ua(ago(env, 1)) + ' 19:40' });
  put(env, 11, { id: 'op-back', day: 1, amt: 50.5, desc: 'Сільпо', note: '↩ повернення' });
  put(env, 12, { id: 'op-wait', day: 0, amt: -99, desc: 'АТБ', note: 'АТБ · ⏳ в обробці', status: '🏦 чернетка' });
  put(env, 13, { id: 'op-cafe', day: 1, amt: -77, desc: 'Кава', cat: 'Кафе й ресторани' });
  put(env, 14, { id: 'op-person', day: 2, amt: -610, desc: 'Іван П.', mcc: 4829 });
  put(env, 15, { id: 'op-card', day: 2, amt: -30, desc: 'Ринок 4111 1111 2222 3333', time: '' });
  put(env, 16, { id: 'op-twin#2', day: 2, amt: 0 });
  journal(env).getRange('A17:E17').setValues([[env.Utilities.parseDate(ago(env, 1), TZ, 'yyyy-MM-dd'), 45, 'Продукти', 'готівкою', '✅ факт']]);
  c.cnModule('receipts', true);
  const q = env.state.sent[0];
  assert.ok(q.url === 'https://' + HOST + '/api/v1/public/table/purchases' && q.method === 'post');
  assert.strictEqual(JSON.stringify(Object.keys(q.body)), JSON.stringify(['since', 'purchases']));
  assert.strictEqual(q.body.since, ago(env, 2), 'перший день з банку в журналі');
  assert.strictEqual(q.body.purchases.length, 4);
  q.body.purchases.forEach(p => { assert.strictEqual(JSON.stringify(Object.keys(p)), JSON.stringify(['op', 'at', 'amount', 'shop'])); assert.ok(/^[0-9a-f]{20}$/.test(p.op)); });
  const by = sum => q.body.purchases.find(p => p.amount === sum);
  assert.ok(by(314.2) && by(-50.5) && by(610) && by(30), 'повернення мінусом, готівки й «в обробці» немає');
  assert.strictEqual(by(314.2).at, env.Utilities.parseDate(ago(env, 1) + ' 19:40:00', TZ, 'yyyy-MM-dd HH:mm:ss').toISOString());
  assert.strictEqual(by(610).shop, 'Переказ'); assert.strictEqual(by(30).shop, 'Ринок');
  ['op-food', 'день народження', 'Іван', '4111', 'Кава', 'Продукти', 'mono'].forEach(x => assert.ok(q.raw.indexOf(x) < 0, x));
});

t('«🧾 20 товарів» is a note on the sum: your own note stays, after sorting the note follows its operation, no new rows', () => {
  const env = setup([KEY]), c = env.ctx, j = journal(env);
  put(env, 10, { id: 'a', day: 3, amt: -100 });
  put(env, 11, { id: 'b', day: 2, amt: -200 });
  put(env, 12, { id: 'c', day: 1, amt: -300 });
  j.getRange('B11').setNote('перевірити');
  env.state.answer = body => goods(body, 3);
  c.cnModule('receipts', true);
  const text = "🧾 20 товарів\nМ'ясо і риба · Молочне, сири, яйця";
  assert.strictEqual(noteAt(env, 'a'), text); assert.strictEqual(noteAt(env, 'c'), text);
  assert.strictEqual(j.getRange('B11').getNote(), 'перевірити', 'ваша примітка лишилась');
  j.getRange('B11').setNote('');
  j.getRange('A20:E20').setValues([[env.Utilities.parseDate(ago(env, 0), TZ, 'yyyy-MM-dd'), 45, 'Продукти', 'ринок', '✅ факт']]);
  const rows = c.readJournal_(env.ss).filter(o => !o.blank).length;
  assert.strictEqual(c.sortJournal_(env.ss), true);
  assert.strictEqual(c.readJournal_(env.ss).filter(o => !o.blank).length, rows);
  const ids = j.getRange('Y5:Y40').getValues().map(r => String(r[0])), notes = j.getRange('B5:B40').getNotes().map(r => r[0]);
  assert.strictEqual(JSON.stringify(ids.filter((x, i) => notes[i])), JSON.stringify(['c', 'a']), 'примітки біля своїх операцій: ' + JSON.stringify(ids));
  assert.ok(ids.indexOf('c') !== 7 && ids.indexOf('a') !== 5, 'рядки справді переїхали');
  assert.strictEqual(c.sortJournal_(env.ss), false);
});

t('after each scheduled import one request for 45 days; the first time everything; older operations appeared: everything again', () => {
  const env = setup([MONO, KEY]), c = env.ctx;
  c.connectMono();
  put(env, 10, { id: 'old', day: 200, amt: -100 });
  put(env, 11, { id: 'mid', day: 44, amt: -200 });
  c.cnModule('receipts', true);
  assert.strictEqual(env.state.sent[0].body.since, ago(env, 200)); assert.strictEqual(env.state.sent[0].body.purchases.length, 2);
  env.state.items = [{ id: 'm1', time: Math.floor(Date.now() / 1000) - 60, description: 'АТБ', mcc: 5411, amount: -12000, balance: 888000 }];
  env.state.answer = body => goods(body, 1);
  assert.ok(c.mbsImport());
  assert.strictEqual(env.state.sent.length, 2);
  const q = env.state.sent[1].body;
  assert.strictEqual(q.since, ago(env, 45)); assert.strictEqual(q.purchases.length, 2, 'нова й та, що 44 дні тому');
  assert.ok(/🧾 20 товарів/.test(noteAt(env, 'm1')));
  assert.ok(/🧾 Чеки: \d\d\.\d\d \d\d:\d\d, 2 покупки, з чеком 1/.test(c.rctLine_(env.ss)), c.rctLine_(env.ss));
  put(env, 60, { id: 'older', day: 230, amt: -50 });
  c.mbsImport();
  assert.strictEqual(env.state.sent[2].body.since, ago(env, 230)); assert.strictEqual(env.state.sent[2].body.purchases.length, 4);
});

t('more than 400: the newest, only whole days; rctPick_ is pure', () => {
  const env = setup(), c = env.ctx, day = d => ago(env, d);
  const list = Array.from({ length: 450 }, (x, i) => ({ key: day(Math.floor(i / 3)) }));
  const p = c.rctPick_(list, day(149), '', day(0));
  assert.strictEqual(p.since, day(132)); assert.strictEqual(p.items.length, 399, '133 повних дні по 3');
  assert.strictEqual(c.rctPick_(list, day(149), day(149), day(0)).since, day(45));
  assert.strictEqual(c.rctPick_(list.slice(0, 9), day(2), day(2), day(0)).since, day(2), 'банк підключено нещодавно');
});

t('switch off: purchases wiped at Varenyk, key and notes gone; Varenyk silent: the next import finishes it', () => {
  const env = setup([MONO, KEY, KEY]), c = env.ctx;
  c.connectMono();
  put(env, 10, { id: 'a', day: 1, amt: -100 });
  env.state.answer = body => goods(body, 1);
  c.cnModule('receipts', true);
  assert.ok(noteAt(env, 'a'));
  env.state.answer = () => ({ code: 200, body: { ok: true } });
  let r = c.cnModule('receipts', false);
  assert.ok(/покупки у Варенику стерто, ключ теж/.test(r.lines.join(' ')));
  assert.strictEqual(env.state.sent[1].method, 'delete');
  assert.ok(!noteAt(env, 'a') && !env.userProps.getProperty('vrk_key') && !env.docProps.getProperty('rct_first'));
  c.mbsImport();
  assert.strictEqual(env.state.sent.length, 2, 'вимкнено: імпорт нічого не шле');
  env.state.answer = body => goods(body, 1);
  c.cnModule('receipts', true);
  env.state.answer = () => ({ code: 502, body: '<html>' });
  r = c.cnModule('receipts', false);
  assert.ok(/⚠️ вимкнено, але Вареник не відповів \(код 502\)/.test(r.lines.join(' ')), r.lines.join(' '));
  assert.ok(env.userProps.getProperty('vrk_key') && !noteAt(env, 'a'));
  env.state.answer = () => ({ code: 200, body: { ok: true } });
  c.mbsImport();
  assert.strictEqual(env.state.sent.slice(-1)[0].method, 'delete');
  assert.ok(!env.userProps.getProperty('vrk_key'));
});

t('a failure does not touch the import: the reason is in «Стан таблиці» without the key; a dead key is erased and asked again', () => {
  const env = setup([MONO, KEY, KEY]), c = env.ctx;
  c.connectMono();
  put(env, 10, { id: 'a', day: 1, amt: -100 });
  env.state.answer = body => goods(body, 1);
  c.cnModule('receipts', true);
  env.state.items = [{ id: 'm1', time: Math.floor(Date.now() / 1000) - 60, description: 'АТБ', mcc: 5411, amount: -12000, balance: 888000 }];
  [() => { throw new Error('DNS ' + KEY); }, () => ({ code: 500, body: 'x' }), () => ({ code: 200, body: 'не json' }), () => ({ code: 402, body: { detail: 'x' } })].forEach((bad, i) => {
    env.state.answer = bad;
    const r = c.mbsImport();
    assert.ok(r && r.drafts === (i ? 0 : 1), 'імпорт зроблено');
    const line = c.rctLine_(env.ss);
    assert.ok(/1 покупка, з чеком 1\. ⚠️/.test(line) && line.indexOf(KEY) < 0, line);
  });
  assert.ok(/🧾/.test(noteAt(env, 'a')), 'примітки лишились');
  c.tableStatus();
  assert.ok(/🧾 Чеки: .*Вареник зі сметаною/.test(env.calls.dialogs.pop().html));
  [[403, '<!DOCTYPE html>', /⚠️ .*Вареник не відповів \(код 403\)/], [401, '<!DOCTYPE html>', /⚠️ .*Вареник не відповів \(код 401\)/], [403, { detail: 'x' }, /⚠️ .*ще на пробі в автора/]].forEach(x => {
    env.state.answer = () => ({ code: x[0], body: x[1] });
    c.mbsImport();
    assert.ok(x[2].test(c.rctLine_(env.ss)) && env.userProps.getProperty('vrk_key'), 'відповів захист перед сервером: ключ лишається. ' + c.rctLine_(env.ss));
  });
  env.state.answer = () => ({ code: 401, body: { detail: 'x' } });
  c.mbsImport();
  assert.ok(!env.userProps.getProperty('vrk_key') && /ключ більше не діє/.test(c.rctLine_(env.ss)));
  c.cnModule('receipts', false);
  env.state.answer = body => goods(body, 1);
  assert.ok(/увімкнено ✓: 2 покупки, з чеком 1/.test(c.cnModule('receipts', true).lines.join(' ')));
});

t('a table built before this version: the row of the module appears when it is first switched on, your other choices stay', () => {
  const env = setup([KEY]), c = env.ctx, st = env.ss.getSheetByName('Налаштування'), k = K(c, 'MODS').length - 1;
  assert.strictEqual(K(c, 'MODS')[k].id, 'receipts', 'новий модуль у кінці списку');
  st.getRange(44 + k, 1, 1, 3).setValues([['', '', '']]);
  const mods = JSON.parse(env.docProps.getProperty('mods')); delete mods.receipts; env.docProps.setProperty('mods', JSON.stringify(mods));
  K(c, 'MODS_CACHE_ = null');
  const was = JSON.stringify(st.getRange(44, 1, k, 2).getValues());
  assert.strictEqual(c.modOn_('receipts'), false);
  c.mbsTick();
  assert.strictEqual(env.state.sent.length, 0);
  assert.strictEqual(cell(env)[0], '', 'поки вимкнено, блоку не чіпаємо');
  c.cnModule('receipts', true);
  assert.strictEqual(JSON.stringify(cell(env)), JSON.stringify(['🧾 Чеки', 'так']));
  assert.strictEqual(JSON.stringify(st.getRange(44, 1, k, 2).getValues()), was);
});

console.log(n + ' tests passed');
