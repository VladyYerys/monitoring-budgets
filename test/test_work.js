// «💼 Робота» (0.9.1): друга робота окремо: завдання, межа на матеріали, гроші, що прийшли, чистими, вечірній рядок. Крок 62.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock'), kit = require('./perfkit');
const K = (c, s) => vm.runInContext(s, c);
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const TZ = 'Europe/Kiev', GOAL = '🎯 Мої цілі', WORK = '💼 Робота', WAIT = '⏳ чекаємо', FACT = '✅ факт', DRAFT = '🏦 чернетка', IN = 'Гроші за роботу', OUT = 'Матеріали для роботи', BOT = '123456789:' + 'A'.repeat(35);
const eq = (a, b, m) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), m), sp = s => String(s === null || s === undefined ? '' : s).replace(/\u00a0/g, ' ');
const at = (k, hm) => Date.parse(k + 'T' + (hm || '10:00') + ':00+02:00');

const PAY = [['Зарплата тест', 'Зарплата', 31000, 7, 'щомісяця'], ['Аванс тест', 'Зарплата', 26000, 22, 'щомісяця'], ['Оренда тест', 'Оренда житла', 14300, 3, 'щомісяця'], ['Їжа тест', 'Продукти', 17400, 1, 'щомісяця', '', '', '', 'так', '', 'бюджет на місяць']];
function setup(o) {
  o = o || {};
  const env = makeEnv({ promptText: BOT, mono: (url, q) => {
    if (/\/bank\/currency$/.test(url)) return { code: 200, body: [{ currencyCodeA: 840, currencyCodeB: 980, rateBuy: 39.2, rateSell: 40 }] };
    const m = url.match(/api\.telegram\.org\/bot[^/]+\/(\w+)/);
    if (!m) return { code: 404, body: 'no' };
    const b = typeof q.payload === 'string' ? JSON.parse(q.payload) : null; env.tg.push([sp(b && b.text), b && b.disable_notification]);
    return { code: 200, body: { ok: true, result: m[1] === 'getUpdates' ? [] : {} } };
  } });
  env.tg = []; env.D = k => env.Utilities.parseDate(k + ' 00:00:00', TZ, 'yyyy-MM-dd HH:mm:ss');
  kit.freeze(env, at(o.at || '2027-03-10'));
  env.ss.insertSheet('Аркуш1'); env.ctx.setupTemplate();
  env.ss.getSheetByName('Налаштування').getRange('B4').setValue(env.D('2026-12-01'));
  const reg = env.ss.getSheetByName('Регулярні');
  reg.getRange(5, 1, 50, 9).setValues(Array.from({ length: 50 }, () => Array(9).fill('')));
  PAY.forEach((x, i) => { const r = x.concat(Array(16 - x.length).fill('')); if (r[8] === '') r[8] = 'так'; reg.getRange(5 + i, 1, 1, 9).setValues([r.slice(0, 9)]); reg.getRange(5 + i, 11, 1, 6).setValues([r.slice(10, 16)]); });
  const L = K(env.ctx, 'GL'), g = env.ss.getSheetByName(GOAL);
  if (o.goal !== false) { g.getRange(L.name, 2).setValue('Море'); g.getRange(L.sum, 2).setValue(90000); }
  if (o.bot) env.userProps.setProperties({ tg_token: BOT, tg_chat: '77' });
  if (o.on !== false) edit(env, GOAL, L.work, 1, true);
  if (o.cap) edit(env, WORK, WK(env).cap, 2, o.cap);
  (o.tasks || []).forEach(x => add(env, x[0], x[1], x[2], x[3]));
  put(env, o.rows || []);
  if (o.rows) sync(env);
  env.tg.length = 0;
  return env;
}
const WK = env => K(env.ctx, 'WK'), W = env => env.ss.getSheetByName(WORK), J = env => env.ss.getSheetByName('Журнал');
const edit = (env, sheet, r, c, v) => { const cell = env.ss.getSheetByName(sheet).getRange(r, c); cell.setValue(v); kit.recalc(env); env.ctx.mbsEdit({ range: cell, source: env.ss }); kit.recalc(env); };
const form = (env, name, mat, earn, due) => { const w = WK(env); [[w.what, name], [w.mat, mat], [w.earn, earn], [w.due, due]].filter(x => x[1] !== undefined && x[1] !== '').forEach(x => edit(env, WORK, x[0], 2, x[1])); return sp(W(env).getRange(w.say, 1).getValue()); };
const add = (env, name, mat, earn, due) => { const s = form(env, name, mat, earn, due); edit(env, WORK, WK(env).add, 1, true); return s; };
const sync = env => { env.ctx.regPlansSync_(env.ss); kit.recalc(env); };
let id = 0;
function put(env, rows) {
  const j = J(env), v = j.getRange(5, 1, 200, 5).getValues(); let r = 5 + v.findIndex((x, i) => v.slice(i).every(y => y.every(z => z === '')));
  rows.forEach(x => { j.getRange(r, 1, 1, 5).setValues([[env.D(x[0]), Math.abs(x[1]), x[2], x[3], x[4] || FACT]]); if (x[5] !== false) j.getRange(r, 25, 1, 4).setValues([['w' + (++id), x[3], x[1], 4829]]); j.getRange(r, 31).setValue(at('2027-03-01') + r); r++; });
  kit.recalc(env);
}
/** Список на вкладці: [назва, ще винні, дата, стан, матеріали, заробіток, прийшло] */
const list = env => W(env).getRange(WK(env).list, 1, 20, 7).getValues().filter(r => r[0]).map(r => r.map(x => (Object.prototype.toString.call(x) === '[object Date]' ? env.Utilities.formatDate(x, TZ, 'yyyy-MM-dd') : x)));
const top = env => W(env).getRange(1, 1, 7, 1).getValues().map(r => sp(r[0])), rowOf = (env, i) => WK(env).list + i;
const all = env => env.ctx.readJournal_(env.ss).filter(o => !o.blank), jr = (env, s) => all(env).filter(o => o.d.indexOf('[Робота] ' + s) === 0).map(o => [o.key, o.b, o.c, o.d, o.e]);
const asks = env => { const L = K(env.ctx, 'GL'), g = env.ss.getSheetByName(GOAL); return g.getRange(L.q, 1, K(env.ctx, 'FV_N'), 2).getValues().map((r, i) => ({ text: sp(r[0]).replace(/\n/g, ' / '), list: (g.getRange(L.q + i, 2).getDataValidation() || { spec: {} }).spec.list, r: L.q + i })).filter(x => x.text); };
const answer = (env, re, v) => { const q = asks(env).find(x => re.test(x.text)); assert.ok(q, JSON.stringify(asks(env))); edit(env, GOAL, q.r, 2, v); };

t('модуль типово «ні»: вкладки немає; галочка на «🎯 Мої цілі» вмикає його з телефона: вкладка друга, дві категорії, модуль «так»; зняли: вкладку сховано, завдання на місці', () => {
  const env = setup({ on: false }), L = K(env.ctx, 'GL'), g = env.ss.getSheetByName(GOAL), mod = () => env.ss.getSheetByName('Налаштування').getRange('A44:B60').getValues().find(r => r[0] === '💼 Друга робота')[1];
  eq([W(env), mod(), g.getRange(L.work, 1, 1, 2).getValues()[0]], [null, 'ні', [false, '💼 Є друга робота чи замовлення: вести окремо']]);
  edit(env, GOAL, L.work, 1, true); eq([env.ss.getSheets().slice(0, 3).map(s => s.getName()), mod(), W(env).isSheetHidden()], [[GOAL, WORK, '💳 Платежі'], 'так', false]);
  const d = env.ss.getSheetByName('Довідник').getRange('A5:E84').getValues(); eq([d.find(r => r[0] === OUT), d.find(r => r[0] === IN)], [[OUT, 'Витрати', '💼 Робота', '', ''], [IN, 'Надходження', '💵 Надходження', '', 'надходження']]);
  add(env, 'Сайт тест', 2300, 4600, '31.03'); edit(env, GOAL, L.work, 1, false); eq([W(env).isSheetHidden(), mod(), list(env).length, g.getRange(L.work, 2).getValue()], [true, 'ні', 1, '💼 Є друга робота чи замовлення: вести окремо']);
  edit(env, GOAL, L.work, 1, true); eq([W(env).isSheetHidden(), sp(g.getRange(L.work, 2).getValue())], [false, '💼 Друга робота: вкладка «💼 Робота», чекаємо 6 900 ₴']); eq(top(setup())[1], 'Додайте перше завдання');
});

t('нове завдання: відповідь одразу: чи в межі й що станеться з ціллю, якщо заплатять і якщо ні; без назви чи дати не додає; додали: список, «⏳ чекаємо» в журналі, форма порожня', () => {
  const env = setup({ cap: '8 тис.' }); eq(form(env, '', 2300), 'Матеріали 2 300 ₴: у межі, на місяць лишиться 5 700 ₴. Заплатять: ціль на місці. Не заплатять: далі на 3 дні. Заробітку не вписано: повернуться лише свої. Впишіть, що або для кого.');
  assert.ok(/^Матеріали 2 300 ₴: у межі, на місяць лишиться 5 700 ₴\. Заплатять: ціль ближче на \d+ (день|дні|днів)\. Не заплатять: далі на 3 дні\. Впишіть, коли чекаєте гроші\.$/.test(form(env, 'Сайт · тест', '', '4 600')), form(env));
  edit(env, WORK, WK(env).add, 1, true); eq([list(env), W(env).getRange(WK(env).add, 1).getValue()], [[], false]);
  assert.ok(/Беремо\? Поставте галочку\.$/.test(form(env, '', '', '', '31.03'))); edit(env, WORK, WK(env).add, 1, true);
  eq([list(env), jr(env, 'Сайт тест')], [[['Сайт тест', 6900, '2027-03-31', WAIT, 2300, 4600, '']], [['2027-03-31', 6900, IN, '[Робота] Сайт тест', WAIT]]]);
  eq(W(env).getRange(WK(env).what, 2, 4, 1).getValues().map(r => r[0]), ['', '', '', '']); eq(top(env).slice(1, 5), ['Чекаємо 6 900 ₴', 'Свої назад 2 300 ₴ · заробіток 4 600 ₴', 'Найближче: 31.03 «Сайт тест», 6 900 ₴.', '▰▰▰▱▱▱▱▱▱▱ матеріали цього місяця: 2 300 ₴ з 8 000 ₴']);
  assert.ok(/понад межу на 700 ₴\. Попросіть частину наперед\./.test(form(env, 'Кухня тест', 6400, 3700, '05.03')) && /Дата вже минула: перевірте\.$/.test(form(env))); edit(env, WORK, WK(env).add, 1, true);
  eq(top(env)[3], '⏰ Дата минула: «Кухня тест» 10 100 ₴, чекали 05.03. Прийшли чи нова дата?'); assert.ok(/8 700 ₴ з 8 000 ₴\. Далі краще передоплатою\.$/.test(top(env)[4]));
  const c = env.ctx; eq([c.workDay_('31.12', TZ, '2027-01-10'), c.workDay_('15.01', TZ, '2027-12-20'), c.workDay_('31.02', TZ, '2027-01-10'), c.workDay_('січень 2028', TZ, '2027-01-10')], ['2027-12-31', '2028-01-15', '', '2028-01-31']);
});

t('гроші, яких ще немає, дати цілі не рухають: ні чекання, ні матеріали; «Чекаємо (у дату не йде)» каже, скільки', () => {
  const clean = setup(), env = setup({ tasks: [['Сайт тест', 2300, 4600, '31.03']], rows: [['2027-02-11', -1300, OUT, 'TECH TEST'], ['2027-03-08', -2300, OUT, 'TECH TEST']] }), s = e => JSON.parse(e.docProps.getProperty('goal_state'));
  eq([s(env).date, s(env).wait, s(env).parts.life], [s(clean).date, 6900, s(clean).parts.life]);
  const c = env.ctx, rows = c.readJournal_(env.ss), types = c.catTypes_(env.ss); eq(c.paceCovered_(rows, {}, [], types, '2027-03-10'), 3600, 'матеріали не щоденний темп');
});

t('гроші з банку: та сама сума, назва в описі чи єдине завдання: таблиця додає сама; частина: спершу свої, решта заробіток; усе прийшло: закрито; тихий рядок одразу', () => {
  const env = setup({ bot: true, tasks: [['Сайт тест', 2300, 4600, '31.03'], ['Кухня Олега', 3100, 3700, '20.03']] });
  put(env, [['2027-03-10', 6800, IN, 'Від: Ірина Тест']]); sync(env);
  eq([list(env)[1].slice(0, 7), jr(env, 'Кухня Олега')], [['Кухня Олега', '', '2027-03-20', '✓ прийшли', 3100, 3700, 6800], [['2027-03-10', 6800, IN, '[Робота] Кухня Олега · Від: Ірина Тест', FACT]]], 'та сама сума');
  eq(env.tg, [['🏆 «Кухня Олега»: прийшло 6 800 ₴. Свої назад 3 100 ₴, заробіток 3 700 ₴. Розрахувались повністю.', true]]); env.tg.length = 0;
  put(env, [['2027-03-10', 3000, IN, 'Від: Марія Тест']]); sync(env); eq([list(env)[0], jr(env, 'Сайт тест').map(x => [x[1], x[4]])], [['Сайт тест', 3900, '2027-03-31', WAIT, 2300, 4600, 3000], [[3900, WAIT], [3000, FACT]]], 'єдине відкрите');
  eq([env.tg[0][0], top(env)[2]], ['💼 «Сайт тест»: прийшло 3 000 ₴. Свої назад 2 300 ₴, заробіток 700 ₴. Ще чекаємо 3 900 ₴.', 'Свої вже повернулись, далі лише заробіток.']); env.tg.length = 0; sync(env); eq(env.tg, [], 'двічі про те саме ні');
  const two = setup({ tasks: [['Сайт тест', 2300, 4600, '31.03'], ['Кухня Олега', 3100, 3700, '20.03']], rows: [['2027-03-10', 1900, IN, 'Від: Олег · за кухню']] }); eq(list(two).map(r => r[6]), ['', 1900], 'назва завдання в описі');
});

t('не ясно, за яке завдання: питає в «П\'яти хвилинах» і не вгадує; без категорії: спершу ваші завдання, далі категорії; «без завдання»: більше не питає; гроші до завдань не чіпає', () => {
  const rows = [['2027-03-10', 1700, IN, 'Від: Марія Тест'], ['2027-03-09', 2900, '', 'Від: Ірина Тест', DRAFT], ['2027-02-20', 5400, IN, 'Від: Давнє Тест']], env = setup({ tasks: [['Сайт тест', 2300, 4600, '31.03'], ['Кухня тест', 3100, 3700, '20.03']], rows: rows });
  eq(list(env).map(r => r[6]), ['', '']); env.ctx.goalSync_(env.ss, null, { force: true }); const a = asks(env), l = a.find(x => /Ірина/.test(x.text)).list;
  eq(a.map(x => x.text), ['Від: Марія Тест / 10.03 · +1 700 ₴: за яку роботу?', 'Від: Ірина Тест / 09.03 · +2 900 ₴']); eq([a[0].list, l.slice(0, 3), l.indexOf('Продукти') > 5], [['💼 Сайт тест', '💼 Кухня тест', 'без завдання'], ['💼 Сайт тест', '💼 Кухня тест', 'Зарплата'], true]);
  answer(env, /Ірина/, '💼 Кухня тест'); eq([list(env)[1][6], jr(env, 'Кухня тест').map(x => [x[1], x[2], x[4]])], [2900, [[3900, IN, WAIT], [2900, IN, FACT]]]);
  answer(env, /Марія/, 'без завдання'); env.ctx.goalSync_(env.ss, null, { force: true }); eq([asks(env), list(env)[0][6]], [[], '']); sync(env); eq(list(env).map(r => r[6]), ['', 2900]);
});

t('ваша відповідь у «Стані»: «готівкою»: надходження записує таблиця; «на картку»: знаходить операцію за сумою або чекає її; «скасовано»: рядка в журналі немає; передумали: знову чекаємо', () => {
  const env = setup({ tasks: [['Сайт тест', 2300, 4600, '31.03'], ['Кухня тест', 3100, 3700, '20.03'], ['Полиці тест', 0, 1900, '15.03'], ['Лампа тест', 640, 900, '16.03']], rows: [['2027-03-09', 6800, 'Інші надходження', 'Від: Ірина Тест']] }), st = (i, v) => edit(env, WORK, rowOf(env, i), 4, v);
  st(0, '💵 готівкою'); eq([list(env)[0], jr(env, 'Сайт тест')], [['Сайт тест', '', '2027-03-31', '✓ прийшли', 2300, 4600, 6900], [['2027-03-10', 6900, IN, '[Робота] Сайт тест · готівка', FACT]]]);
  st(1, '✓ прийшли'); eq([list(env)[1][6], jr(env, 'Кухня тест')], [6800, [['2027-03-09', 6800, IN, '[Робота] Кухня тест · Від: Ірина Тест', FACT]]], 'операція з тією самою сумою');
  st(2, '✓ прийшли'); eq([list(env)[2].slice(1, 7), jr(env, 'Полиці тест')], [['', '2027-03-15', '✓ прийшли', '', 1900, ''], []]); put(env, [['2027-03-10', 1900, IN, 'Від: Юля Тест']]); sync(env); eq([list(env)[2][6], list(env)[3][6]], [1900, ''], 'операція прийшла пізніше: до свого, а не до відкритого');
  st(3, '✕ скасовано'); eq([list(env)[3][1], jr(env, 'Лампа тест')], ['', []]); st(3, WAIT); eq([list(env)[3][1], jr(env, 'Лампа тест').length], [1540, 1]);
  const o = all(env).find(x => /Ірина/.test(x.d)); J(env).getRange(o.row, 3, 1, 2).setValues([['Подарунки', 'помилка']]); kit.recalc(env); sync(env); eq(list(env)[1].slice(3), ['✓ прийшли', 3100, 3700, ''], 'закрили ви: лишається');
});

t('«П\'ять хвилин»: дата минула: «прийшли готівкою», нова дата й «більше не чекаю» міняють і вкладку, і журнал; місія «нагадати»', () => {
  const env = setup({ tasks: [['Сайт тест', 2300, 4600, '05.03'], ['Кухня тест', 3100, 3700, '04.03'], ['Полиці тест', 0, 1900, '03.03']], rows: [['2027-03-09', 640, 'Подарунки', 'NOVA TEST']] }); env.ctx.goalSync_(env.ss, null, { force: true });
  eq(asks(env)[0].list, ['прийшли', 'прийшли готівкою', 'перенести на тиждень', 'перенести на місяць', 'більше не чекаю']);
  const L = K(env.ctx, 'GL'), mis = env.ss.getSheetByName(GOAL).getRange(L.mis, 1, 6, 2).getValues().map(r => sp(r.join(' '))); assert.ok(mis.some(x => /Нагадати про «Сайт тест»: 6 900 ₴ чекаєте з 05\.03\. Одне коротке повідомлення\./.test(x)) && mis.some(x => /Прийдуть і підуть на ціль: ціль ближче/.test(x)), mis.join('\n'));
  answer(env, /Сайт/, 'перенести на місяць'); answer(env, /Кухня/, 'прийшли готівкою'); answer(env, /Полиці/, 'більше не чекаю');
  eq([list(env).map(r => [r[2], r[3]]), jr(env, 'Сайт').map(x => x[0]), jr(env, 'Кухня').map(x => [x[0], x[4]]), jr(env, 'Полиці')], [[['2027-04-10', WAIT], ['2027-03-04', '✓ прийшли'], ['2027-03-03', '✕ скасовано']], ['2027-04-10'], [['2027-03-10', FACT]], []]);
});

t('правки: назву, суму, дату змінили на вкладці: журнал за ними; дату чи суму рядка «чекаємо» змінили в журналі: вкладка за ним; поставили «план»: рядок ваш; дві однакові назви розрізняються', () => {
  const env = setup({ tasks: [['Сайт тест', 2300, 4600, '31.03']] }); edit(env, WORK, rowOf(env, 0), 1, 'Сайт Олега'); edit(env, WORK, rowOf(env, 0), 6, '5 100'); edit(env, WORK, rowOf(env, 0), 3, '02.04'); eq([jr(env, 'Сайт'), list(env)[0].slice(0, 4)], [[['2027-04-02', 7400, IN, '[Робота] Сайт Олега', WAIT]], ['Сайт Олега', 7400, '2027-04-02', WAIT]]);
  const o = all(env).find(x => x.e === WAIT); J(env).getRange(o.row, 1).setValue(env.D('2027-04-09')); J(env).getRange(o.row, 2).setValue(7000); kit.recalc(env); sync(env); eq(list(env)[0], ['Сайт Олега', 7000, '2027-04-09', WAIT, 2300, 4700, '']);
  const p = all(env).find(x => x.e === WAIT); J(env).getRange(p.row, 5).setValue('план'); kit.recalc(env); sync(env); sync(env); eq(jr(env, 'Сайт').map(x => x[4]), ['план'], 'ви певні: у прогноз іде');
  const two = setup({ tasks: [['Марія', 0, 1900, '31.03'], ['марія', 0, 2900, '30.04']] }); eq([list(two).map(r => r[0]), jr(two, 'Марія').length + jr(two, 'марія').length], [['Марія', 'марія (2)'], 2]);
  edit(two, WORK, rowOf(two, 0), 1, ''); eq([list(two).length, jr(two, 'Марія')], [1, []], 'рядок стерли: журнал за ним');
});

t('чистими: середнє повних місяців, скільки бракує до бажаного й коли тоді ціль; менше місяця: «цього місяця»; матеріалів більше, ніж прийшло: так і каже', () => {
  const rows = [['2027-01-12', -2700, OUT, 'TECH TEST'], ['2027-01-28', 6200, IN, 'Від: А'], ['2027-02-11', -1300, OUT, 'TECH TEST'], ['2027-02-25', 5900, IN, 'Від: А'], ['2027-03-08', -2300, OUT, 'TECH TEST']];
  const env = setup({ rows: rows }); edit(env, WORK, WK(env).want, 2, '1 400 $'); eq(W(env).getRange(WK(env).want, 2, 1, 2).getValues()[0], [1400, '$']); eq(top(env)[5], 'Чистими ≈ 4 050 ₴ на місяць (за 2 місяці). До бажаних 1 400 $ бракує 51 950 ₴.');
  assert.ok(/^З такою роботою ціль: [а-яії]+ 2027 замість [а-яії]+ 2027, з 1 400 \$ на місяць: [а-яії]+ 2027\.$/.test(top(env)[6]), top(env)[6]);
  const net = (r, k) => env.ctx.workNet_(r.map(x => ({ key: x[0], c: x[2], b: Math.abs(x[1]), e: FACT, m: 0 })), k || '2027-03-10'); eq([net(rows), net(rows, '2027-02-10'), net(rows, '2027-01-30'), net(rows.slice(4)), net([])], [{ per: 4050, n: 2 }, { per: 3500, n: 1 }, { per: 3500, n: 0 }, { per: -2300, n: 0 }, null]);
  eq([top(setup({ rows: rows.slice(4) }))[5], top(setup({ rows: rows.slice(4) }))[4]], ['Поки вклали на 2 300 ₴ більше, ніж прийшло.', 'Матеріали цього місяця: 2 300 ₴. Межу можна вписати внизу.']);
});

t('увечері, лише в день витрат на роботу: один тихий рядок; удруге, вдень, у «Тиші» й без витрат: нічого; закриті понад 45 днів тому зникають зі списку', () => {
  const env = setup({ bot: true, cap: 8000, tasks: [['Сайт тест', 2300, 4600, '31.03']] }), go = hm => { kit.freeze(env, at('2027-03-10', hm)); env.tg.length = 0; env.ctx.eveningIfDue_(env.ss); return env.tg.slice(); };
  put(env, [['2027-03-10', -840, OUT, 'TECH TEST'], ['2027-03-10', -410, 'Продукти', 'NOVA TEST']]); eq([go('15:00'), go('20:05'), go('20:20')], [[], [['💼 На роботу: 840 ₴. За місяць 2 300 ₴ з 8 000 ₴. Ціль на місці.', true]], []]);
  kit.freeze(env, at('2027-03-11', '20:05')); env.tg.length = 0; env.ctx.eveningIfDue_(env.ss); eq(env.tg, [], 'вчорашнє вже сказано'); put(env, [['2027-03-11', -310, OUT, 'TECH TEST']]); kit.freeze(env, at('2027-03-12', '20:05')); env.ctx.eveningIfDue_(env.ss); eq(env.tg.length, 1, 'пізнє вчорашнє: сьогодні');
  env.ntMode('Тиша'); put(env, [['2027-03-13', -350, OUT, 'TECH TEST']]); kit.freeze(env, at('2027-03-13', '20:05')); env.tg.length = 0; env.ctx.eveningIfDue_(env.ss); eq(env.tg, []);
  edit(env, WORK, rowOf(env, 0), 4, '✕ скасовано'); env.ctx.workTidy_(env.ss, '2027-04-20'); eq(list(env).length, 1); env.ctx.workTidy_(env.ss, '2027-05-10'); eq(list(env), []);
});

t('крок 62 на таблиці з 0.9.0: рядок модуля «ні» й галочка, вписана ціль на місці, журнал той самий; вдруге нічого; «📦 Перенести дані» бере завдання й правила', () => {
  const env = setup({ on: false }), c = env.ctx, g = env.ss.getSheetByName(GOAL), L = K(c, 'GL'), set = env.ss.getSheetByName('Налаштування');
  set.getRange('A54:C54').clearDataValidations(); set.getRange('A54:C54').setValues([['', '', '']]); g.getRange(L.work, 1, 1, 2).clearDataValidations(); g.getRange(L.work, 1, 3, 2).setValues([['Як рахуємо', 'на місяць, ₴'], ['Дохід', 57000], ['', '']]); g.getRange(L.roadHead - 2, 1, 3, 2).setValues([['Коли стає легше', 'лишається на місяць'], ['', ''], ['', '']]);   // будова 0.9.0: без рядка роботи
  env.docProps.setProperty('schema_v', '61'); const before = all(env).map(o => o.d + o.b).join(), r = c.schemaRun_(env.ss); eq([r.rep.err, r.rep.steps.filter(x => x.lines[0] !== 'уже було').map(x => x.v)], ['', [62]]);
  eq([set.getRange('A54:B54').getValues()[0], g.getRange(L.work, 1, 1, 2).getValues()[0], g.getRange(L.name, 2).getValue(), g.getRange(L.sum, 2).getValue(), W(env), all(env).map(o => o.d + o.b).join() === before], [['💼 Друга робота', 'ні'], [false, '💼 Є друга робота чи замовлення: вести окремо'], 'Море', 90000, null, true]);
  assert.ok(r.rep.steps.pop().lines.every(x => x.indexOf('—') < 0)); eq(c.schemaRun_(env.ss).ran, false);
  const old = setup({ cap: 8000, tasks: [['Сайт тест', 2300, 4600, '31.03']] }), dst = setup({ on: false, goal: false }), rep = dst.ctx.migrateCore_(old.ss, dst.ss); dst.ctx.modulesApply_(dst.ss, false);
  eq([list(dst)[0].slice(0, 6), W(dst).getRange(WK(dst).cap, 2).getValue(), W(dst).isSheetHidden(), rep.lines.filter(x => /Робота/.test(x))], [['Сайт тест', 6900, '2027-03-31', WAIT, 2300, 4600], 8000, false, ['«💼 Робота»: завдань 1']]);
  eq(setup({ on: false }).ctx.migrateCore_(setup({ on: false }).ss, setup({ on: false }).ss).lines.filter(x => /Робота/.test(x)), [], 'модуля не було: ні слова');
});

console.log(n + ' tests passed');
