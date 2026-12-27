// Усі цілі разом (1.0.0): частки й дати, разові плани, бюджети на певні місяці, «кому віддати гроші платежу», незвичайний місяць, свята. Крок 64.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock'), kit = require('./perfkit');
const K = (c, s) => vm.runInContext(s, c);
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const TZ = 'Europe/Kiev', GOAL = '🎯 Моя мета', WAIT = '⏳ чекаємо', PLAN = 'план', FACT = '✅ факт', BOT = '123456789:' + 'A'.repeat(35);
const eq = (a, b, m) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), m), sp = s => String(s === null || s === undefined ? '' : s).replace(/\u00a0/g, ' ');
const at = (k, hm) => Date.parse(k + 'T' + (hm || '10:00') + ':00+02:00');
const FX = [{ currencyCodeA: 840, currencyCodeB: 980, rateBuy: 39, rateSell: 40 }, { currencyCodeA: 978, currencyCodeB: 980, rateBuy: 49, rateSell: 50 }];
// лишається на місяць 20 000: 57 000 − 14 300 − 5 000 − 17 700
const BASE = [['Зарплата тест', 'Зарплата', 31000, 7, 'щомісяця'], ['Аванс тест', 'Зарплата', 26000, 22, 'щомісяця'], ['Оренда тест', 'Оренда житла', 14300, 3, 'щомісяця'], ['Комуналка тест', 'Комуналка', 5000, 12, 'щомісяця'], ['Їжа тест', 'Продукти', 17700, 1, 'щомісяця', '', '', '', 'так', '', 'бюджет на місяць']];
const DEBT = ['Телефон', 'Кредит / розстрочка', 4000, 25, 'щомісяця', '2026-12-25', '', '', 'так', '', 'частинами', 16000, 0];
const G = env => env.ss.getSheetByName(GOAL), GL = env => K(env.ctx, 'GL'), R = env => env.ss.getSheetByName('Регулярні');
const state = env => JSON.parse(env.docProps.getProperty('goal_state') || 'null'), five = env => JSON.parse(env.docProps.getProperty('five') || 'null');
/** Клітинка: ключ GL або [ключ, зсув] (рядки блоку мети). */
const cell = (env, k, c) => G(env).getRange(Array.isArray(k) ? GL(env)[k[0]] + k[1] : GL(env)[k], c || 2);
const edit = (env, k, v, c) => { const x = cell(env, k, c); x.setValue(v); env.ctx.mbsEdit({ range: x, source: env.ss }); kit.recalc(env); };
const shown = (env, r) => !G(env).isRowHiddenByUser(r), say = (env, i) => sp(cell(env, ['m' + i, 4], 1).getValue()).replace(/^[▰▱]+ /, '').replace('\n', ' / ');
function setup(o) {
  o = o || {};
  const env = makeEnv({ promptText: BOT, mono: (url, q) => {
    if (/\/bank\/currency$/.test(url)) return { code: 200, body: FX };
    const m = url.match(/api\.telegram\.org\/bot[^/]+\/(\w+)/); if (!m) return { code: 404, body: 'no' };
    const b = typeof q.payload === 'string' ? JSON.parse(q.payload) : null; env.tg.push(sp(b && b.text));
    return { code: 200, body: { ok: true, result: m[1] === 'getUpdates' ? [] : {} } };
  } });
  env.tg = []; env.D = k => env.Utilities.parseDate(k + ' 00:00:00', TZ, 'yyyy-MM-dd HH:mm:ss');
  kit.freeze(env, at(o.at || '2027-03-10')); env.ss.insertSheet('Аркуш1'); env.ctx.setupTemplate();
  env.ss.getSheetByName('Налаштування').getRange('B4').setValue(env.D(o.start || '2027-03-01'));
  R(env).getRange(5, 1, 50, 9).setValues(Array.from({ length: 50 }, () => Array(9).fill(''))); R(env).getRange(5, 11, 50, 6).setValues(Array.from({ length: 50 }, () => Array(6).fill(''))); R(env).getRange(5, 1, 50, 1).setNotes(Array.from({ length: 50 }, () => ['']));
  BASE.concat(o.reg || []).forEach((x, i) => { const r = x.concat(Array(16 - x.length).fill('')).map(v => (/^\d{4}-\d\d-\d\d$/.test(v) ? env.D(v) : v)); if (r[8] === '') r[8] = 'так'; R(env).getRange(5 + i, 1, 1, 9).setValues([r.slice(0, 9)]); R(env).getRange(5 + i, 11, 1, 6).setValues([r.slice(10, 16)]); });
  if (o.jars) R(env).getRange(17, 23, o.jars.length, 4).setValues(o.jars);
  if (o.bot) env.userProps.setProperties({ tg_token: BOT, tg_chat: '77' });
  if (o.rows) { const j = env.ss.getSheetByName('Журнал'); o.rows.forEach((x, i) => { j.getRange(5 + i, 1, 1, 5).setValues([[env.D(x[0]), x[1], x[2], x[3], x[4]]]); if (x[5] !== undefined) j.getRange(5 + i, 25, 1, 3).setValues([['b' + i, x[3], x[5]]]); }); }
  if (o.goal !== false) { cell(env, 'name').setValue('Дім'); cell(env, 'sum').setValue(90000); }
  (o.more || []).forEach((x, i) => x.forEach((v, k) => cell(env, ['m' + i, k]).setValue(v)));
  Object.keys(o.res || {}).forEach(k => cell(env, k).setValue(o.res[k]));
  if (o.more) env.docProps.setProperty('goal_more', String(o.more.length));
  env.ctx.regPlansSync_(env.ss); kit.recalc(env); env.ctx.goalSync_(env.ss, null, { force: true }); env.tg.length = 0;
  return env;
}
const F = o => Object.assign({ today: '2027-03-10', start: 0, tax: 0, life: { per: 17700, bud: 17700, fact: 0 }, lines: [{ name: 'Дохід', kind: 'in', per: 57000 }, { name: 'Оренда', kind: 'must', per: 19300 }] }, o);

t('рахунок: вільне ділиться за частками, зібралась одна: її частка переходить іншим; усі разом закінчуються тоді ж, коли закінчилась би одна на ту саму суму', () => {
  const c = makeEnv({}).ctx, run = (rest, others, w, o) => c.goalRun_(F(Object.assign({ others: others }, o)), rest, w);
  // 20 000 на місяць: головній 16 000, другій 4 000; друга (10 000) готова в третьому місяці, головна (90 000) рівно за п'ять
  const r = run(90000, [{ rest: 10000, share: 0.2 }]); eq(r.dates, ['2027-08-31', '2027-06-15']); eq([r.date, c.goalRun_(F(), 100000).date], ['2027-08-31', '2027-08-31']);
  eq(run(90000, [{ rest: 10000, share: 0.5 }]).dates, ['2027-08-31', '2027-04-30']);
  eq(run(90000, [{ rest: 10000, share: 1 }]).dates, ['2027-08-31', '2027-04-15'], 'головній нічого, доки не зібрано другу'); eq(run(30000, [{ rest: 60000, share: 0.5 }, { rest: 10000, share: 0.25 }]).dates.length, 3);
  eq(run(30000, [], null).dates, ['2027-05-16']); eq([run(null, [{ rest: 5000, share: 0.5 }]).dates, run(0, [{ rest: 20000, share: 0.5 }]).dates], [[], ['2027-03-10', '2027-04-30']], 'головну зібрано: усе іншій');
  // мінус на картці закривається першим, для всіх однаково
  eq(run(90000, [{ rest: 10000, share: 0.2 }], null, { start: -20000 }).dates, ['2027-09-30', '2027-07-16']); eq(run(90000, [{ rest: 10000, share: 0.2 }], { once: 10000 }).dates[0], '2027-08-16', 'разове зверху: на головну');
  eq(run(90000, [{ rest: 10000, share: 0.2 }], null, { life: { per: 60000 } }), Object.assign(run(90000, [], null, { life: { per: 60000 } }), { dates: ['', ''] }), 'плюсу немає: дат немає в жодної');
});

t('разові плани наступних місяців рухають дату, а «лишається на місяць» ні; цього місяця вони вже в прогнозі картки', () => {
  const c = makeEnv({}).ctx, base = c.goalRun_(F(), 40000), one = (ym, sum) => c.goalRun_(F({ ones: [{ ym: ym, sum: sum }] }), 40000); eq(base.date, '2027-05-31'); eq([one('2027-04', -20000).date, one('2027-05', -10000).date, one('2027-04', 20000).date, one('2027-07', -9000).date], ['2027-06-30', '2027-06-15', '2027-04-30', '2027-05-31']);
  eq(one('2027-04', -20000).months.map(m => m.free), base.months.map(m => m.free)); eq(one('2027-04', -45000).date, '2027-08-08', 'більше за вільне місяця: далі закриває наступний');
  const row = (key, b, cat, d, x) => Object.assign({ key: key, b: b, c: cat, d: d, m: 1, e: PLAN, i: 'Витрати', kind: '' }, x), rows = [row('2027-04-15', 3000, 'Подарунки', 'день народження'), row('2027-04-20', 900, 'Подарунки', 'листівка'), row('2027-03-20', 5000, 'Подарунки', 'цього місяця'), row('2027-04-07', 31000, 'Зарплата', '[Регулярний] Зарплата', { i: 'Надходження' }),
    row('2027-05-10', 7000, 'Інші надходження', 'премія', { i: 'Надходження' }), row('2027-05-11', 8000, 'Інші надходження', 'чекаю', { i: 'Надходження', m: 3, e: WAIT }), row('2027-04-01', 2000, 'Заощадження', 'собі', { i: 'Заощадження' }), row('2027-04-02', 600, 'Переказ між своїми рахунками', 'своє', { i: '' })];
  eq(c.goalOnes_(rows, '2027-03-10', {}).list, [{ ym: '2027-04', sum: -3900 }, { ym: '2027-05', sum: 7000 }]); eq(c.goalOnes_(rows, '2027-03-10', { 'Подарунки': 1000 }), { by: { '2027-04|Подарунки': 3900 }, list: [{ ym: '2027-04', sum: -2900 }, { ym: '2027-05', sum: 7000 }] }, 'у межах бюджету категорії разове нічого не додає');
});

t('бюджети: «Довідник» рахується понад щомісячні рядки категорії, а не понад плани саме наступного місяця; бюджет на певні місяці: рядок з кінцем, а не життя назавжди', () => {
  const c = makeEnv({}).ctx, rule = o => Object.assign({ i: 0, on: true, budget: true, amt: 17700, cat: 'Продукти', name: 'Їжа', from: '', to: '' }, o), lines = [{ name: 'Страховка', kind: 'must', per: 500, cat: 'Транспорт' }], T = '2027-11-10';
  eq(c.goalBuds_([rule()], lines, { 'Продукти': { plan: 17700 }, 'Транспорт': { plan: 1300 }, 'Подарунки': { plan: 700 } }, { 'Продукти': { plan: 17700 } }, T), { per: 19200, room: { 'Транспорт': 800, 'Подарунки': 700 }, some: [] });
  const xmas = rule({ i: 7, name: 'Свята 2027', cat: 'Подарунки', amt: 8000, from: '2027-12-01', to: '2027-12-31' }), b = c.goalBuds_([rule(), xmas, rule({ name: 'Старий', to: '2027-10-31' }), rule({ name: 'Довгий', cat: 'Пальне', amt: 900, to: '2029-01-31' })], [], {}, {}, T);
  eq([b.per, b.some.map(l => [l.name, l.kind, l.per, l.from, l.to])], [18600, [['Свята 2027', 'must', 8000, '2027-12', '2027-12']]]);
  eq(c.goalBuds_([rule(), xmas], [], { 'Подарунки': { plan: 8000 } }, { 'Подарунки': { plan: 8000 } }, '2027-12-05').per, 17700, 'у грудні «Довідник» показує той самий бюджет: удруге не рахуємо');
});

t('одна мета: на аркуші лише рядок «➕ Ще одна мета», решти блоків не видно, дата та сама, у стані інших цілей немає', () => {
  const env = setup(), L = GL(env); eq([state(env).date, state(env).all, shown(env, L.m0), shown(env, L.m2 + 4), shown(env, L.moreAdd), cell(env, 'moreAdd').getValue(), cell(env, 'head').getValue()], ['2027-08-16', [], false, false, true, '➕ Ще одна мета', 'Головна мета']);
  const win = o => sp(env.ctx.goalTexts_(Object.assign({}, state(env), { win: Object.assign({ names: ['Ноутбук'], per: 4090 }, o) })).win); eq([win({ ym: '2027-09', day: '2027-09-17' }), win({ ym: '2028-03', day: '2028-03-17' }), win({ ym: '2028-03', day: '' })],
    ['17.09', '17.03.2028', 'у березні 2028'].map(x => 'Найближче: ' + x + ' закриється «Ноутбук», 4 090 ₴ на місяць вільні.'), 'не цього року: з роком');
});

t('➕: блок відкривається з часткою 20 %; вписали, що й скільки: у кожної своя дата, головна далі; змінили частку: перерахувались обидві; стерли: блок зник, дата повернулась', () => {
  const env = setup(), L = GL(env); edit(env, 'moreAdd', true, 1);
  eq([cell(env, 'moreAdd', 1).getValue(), shown(env, L.m0), shown(env, L.m1), cell(env, ['m0', 0], 1).getValue(), cell(env, ['m0', 2]).getValue(), say(env, 0)], [false, true, false, 'Друга мета', 20, 'Впишіть, що й скільки. Частка: скільки з вільних грошей щомісяця йде сюди.']);
  edit(env, ['m0', 0], 'Відпочинок'); eq(say(env, 0), 'Впишіть, скільки потрібно.'); edit(env, ['m0', 1], '20 тис.');
  eq([cell(env, ['m0', 1]).getValue(), say(env, 0), state(env).date, state(env).all.map(x => [x.i, x.name, x.share, x.date]), cell(env, 'head').getValue()], [20000, '0 % · є 0 ₴ з 20 000 ₴ / Серпень 2027', '2027-09-15', [[-1, 'Дім', 0.8, '2027-09-15'], [0, 'Відпочинок', 0.2, '2027-08-31']], 'Головна мета · 80 % вільних']);
  edit(env, ['m0', 2], 0.5); eq([cell(env, ['m0', 2]).getValue(), say(env, 0), state(env).all.map(x => x.date), cell(env, 'head').getValue()], [50, '0 % · є 0 ₴ з 20 000 ₴ / Травень 2027', ['2027-09-15', '2027-05-31'], 'Головна мета · 50 % вільних'], '«50%» таблиця сама робить числом 0,5');
  edit(env, ['m0', 3], 5000); eq([say(env, 0), state(env).date], ['25 % · є 5 000 ₴ з 20 000 ₴ / Травень 2027', '2027-09-08']); edit(env, ['m0', 3], 20000); eq([say(env, 0), state(env).date, cell(env, 'head').getValue()], ['100 % · є 20 000 ₴ з 20 000 ₴ / Зібрано! 🎉 Частка йде іншим.', '2027-08-16', 'Головна мета']);
  [3, 2, 1, 0].forEach(k => edit(env, ['m0', k], '')); eq([shown(env, L.m0), state(env).all, state(env).date, env.docProps.getProperty('goal_more')], [false, [], '2027-08-16', '0']);
});

t('до чотирьох цілей; частки разом понад 100 %: головній нічого й так і сказано; валюта й банка; «📦 Перенести дані» несе все', () => {
  const env = setup({ jars: [['Мандри', 6000, env0 => '', '']].map(r => [r[0], '', 6000, '']), more: [['Відпочинок', 20000, 60, 'Мандри'], ['Ноутбук', '500 $', 60, ''], ['Курси', 9000, '', '']] }), L = GL(env), s = state(env);
  eq([s.all.map(x => [x.name, Math.round(x.share * 100)]), cell(env, 'head').getValue(), shown(env, L.m2), shown(env, L.moreAdd)], [[['Дім', 0], ['Відпочинок', 50], ['Ноутбук', 50], ['Курси', 0]], 'Головна мета · 0 % вільних', true, false]);
  assert.ok(/^30 % · є 6 000 ₴ з 20 000 ₴ \/ .* · частки разом понад 100 %$/.test(say(env, 0)) && /^0 % · є 0 \$ з 500 \$ \/ /.test(say(env, 1)), say(env, 0) + say(env, 1)); eq(say(env, 2), '0 % · є 0 ₴ з 9 000 ₴ / Впишіть частку, і буде дата.'); eq(cell(env, ['m1', 1]).getValue(), '500 $');
  const dst = setup({ goal: false }); dst.ctx.migrateCore_(env.ss, dst.ss); eq([0, 1, 2].map(i => [0, 1, 2, 3].map(k => cell(dst, ['m' + i, k]).getValue())), [['Відпочинок', 20000, 60, 'Мандри'], ['Ноутбук', '500 $', 60, ''], ['Курси', 9000, '', '']]);
  const c = env.ctx, b = (sum, have) => c.goalBlock_(['X', sum, '15%', have], 0); edit(env, ['m2', 3], 'Мандри'); eq(say(env, 2), '⚠️ Ця банка вже в іншої мети: гроші рахуються двічі. Оберіть окрему.'); edit(env, 'resJar', 'мандри'); assert.ok(/^⚠️ Це та сама банка, що й мета/.test(cell(env, 'resSay', 1).getValue())); edit(env, 'resJar', ''); edit(env, ['m2', 3], '');
  edit(env, ['m1', 3], '4 000 ₴'); eq(say(env, 1).split(' / ')[0], '20 % · є 100 $ з 500 $', 'гривні на мету в доларах: за курсом');
  eq([b('500 $', '12 000').typed, b('1,2 млн', 'Мандри').jar, b(700, 0).typed, b('3 000 €', '').cur, b(1, '4 тис').typed, b(1, '').share], [12000, 'Мандри', 0, '€', 4000, 0.15]);
});

t('закрився платіж: питання, кому віддати його гроші; відповідь міняє частки так, щоб уся сума пішла туди, або щомісячне в запас; одна мета без запасу чи мінус: не питаємо', () => {
  const close = env => { const i = 5 + R(env).getRange('A5:A54').getValues().findIndex(r => r[0] === 'Телефон'); R(env).getRange(i, 16).setValue(env.D('2027-03-10')); env.ctx.regPlansSync_(env.ss); kit.recalc(env); env.ctx.goalSync_(env.ss, null, { force: true }); };
  const ask = env => { const L = GL(env); for (let r = L.q; r < L.q + 8; r++) if (/^freed\|/.test(String(G(env).getRange(r, 6).getValue()))) return r; return 0; }, o = { bot: true, reg: [DEBT], more: [['Відпочинок', 40000, 25, '']], res: { resHave: 1100, resPer: 900 } };
  const env = setup(o); eq([ask(env), state(env).months[0].free], [0, 15100]); close(env); const r = ask(env); eq(sp(G(env).getRange(r, 1).getValue()), '🏆 «Телефон» закрито\n4 000 ₴ на місяць вільні: куди їх?'); eq(five(env).free, [{ name: 'Телефон', per: 4000 }]);
  eq(G(env).getRange(r, 2).getDataValidation().values || String(G(env).getRange(r, 6).getValue()).split('\t')[1], 'як і раніше, за частками|на мету «Дім»|на мету «Відпочинок»|у запас'); assert.ok(env.tg.some(x => /🏆 «Телефон» закрито\. 4 000 ₴ на місяць тепер ваші\./.test(x)));
  // було: 15 100 × 25 % = 3 775; стало 3 775 + 4 000 з 19 100: 41 %
  const put = v => { const x = G(env).getRange(r, 2); x.setValue(v); env.ctx.mbsEdit({ range: x, source: env.ss }); kit.recalc(env); }; put('на мету «Відпочинок»'); eq([cell(env, ['m0', 2]).getValue(), cell(env, 'head').getValue(), five(env).free], [41, 'Головна мета · 59 % вільних', []]);
  const log = env.ss.getSheetByName('Щоденник мети'); eq(log.getRange(log.getLastRow(), 8).getValue().replace(/\u00a0/g, ' '), 'Закрито «Телефон»: 4 000 ₴ на мету «Відпочинок»');
  const res = setup(o); close(res); const q = G(res).getRange(ask(res), 2); q.setValue('у запас'); res.ctx.mbsEdit({ range: q, source: res.ss }); eq([cell(res, 'resPer').getValue(), cell(res, ['m0', 2]).getValue()], [4900, 25]);
  const main = setup(o); close(main); const z = G(main).getRange(ask(main), 2); z.setValue('на мету «Дім»'); main.ctx.mbsEdit({ range: z, source: main.ss }); eq(cell(main, ['m0', 2]).getValue(), 20);
  [{ reg: [DEBT] }, { reg: [DEBT, ['Ще оренда', 'Оренда житла', 19000, 9, 'щомісяця']], more: o.more }].forEach(x => { const e = setup(x); close(e); eq([ask(e), five(e).free || []], [0, []]); });
  const c = env.ctx, all = [{ share: 0.5 }, { share: 0.3 }, { share: 0.2 }]; eq([c.moreShift_(all, 10000, 2000, 1), c.moreShift_(all, 10000, 2000, 0), c.moreShift_([{ share: 0 }, { share: 0.335 }, { share: 0.335 }, { share: 0.33 }], 30000, 0, 1)], [[40, 44, 16], [60, 24, 16], [0, 33, 34, 33]]);
  eq([c.freedList_({ all: [], res: null }), c.freedList_({ all: [], res: 0 }), c.freedList_({ all: [{ name: 'А' }, { name: 'Б', done: true }], res: null })], [[], ['на мету', 'у запас'], []]);
});

t('останній тиждень місяця: «чим не схожий на звичайний»: що, скільки, ще щось: разові плани в журналі, дата мети рухається; «звичайний»: більше не питаємо', () => {
  const env = setup({ at: '2027-03-26' }), c = env.ctx, L = GL(env), row = () => { for (let r = L.q; r < L.q + 8; r++) if (/^mon\|/.test(String(G(env).getRange(r, 6).getValue()))) return r; return 0; }, text = r => sp(G(env).getRange(r, 1).getValue()), put = (r, v) => { const x = G(env).getRange(r, 2); x.setValue(v); c.mbsEdit({ range: x, source: env.ss }); kit.recalc(env); };
  eq(row(), 0); kit.freeze(env, at('2027-03-26', '18:05')); c.fiveIfDue_(env.ss); const r = row(), d0 = state(env).date; eq([text(r), five(env).mon], ['Квітень 2027\nчим не схожий на звичайний?', { ym: '2027-04', what: '', n: 0 }]);
  put(r, 'подарунок чи свято'); eq([row(), text(r), G(env).getRange(r, 2).getValue()], [r, 'Квітень 2027\nподарунок чи свято: скільки приблизно?', '']); put(r, 'не знаю'); eq(text(r), '⚠️ Квітень 2027\nнапишіть суму числом'); put(r, '3 000'); eq(text(r), 'Квітень 2027\nще щось?');
  const mine = () => c.readJournal_(env.ss).filter(o => !o.blank && /^Квітень/.test(o.d)).map(o => [o.key, o.b, o.c, o.d, o.e]); eq(mine(), [['2027-04-15', 3000, 'Подарунки', 'Квітень 2027: подарунок чи свято', PLAN]]);
  kit.recalc(env); const s = c.goalSync_(env.ss); assert.ok(s.date > d0 && c.dayDiff_(s.date, d0) <= 6, d0 + ' ' + s.date); eq(s.months[0].free, 20000);
  put(r, 'прийде більше грошей'); put(r, 5000); eq(mine()[1], ['2027-04-15', 5000, 'Інші надходження', 'Квітень 2027: прийде більше грошей', WAIT]); eq(c.goalSync_(env.ss).date, s.date, 'чекаємо: дату не рухає');
  put(r, 'більше нічого'); eq([row(), text(r), five(env).mon, five(env).monD], [0, '✓ Квітень 2027\nзаписано в «Журнал»', undefined, '2027-04']);
  eq([c.monAsk_('2027-03-23'), c.monAsk_('2027-03-24'), c.monAsk_('2027-12-31')], ['', '2027-04', '2028-01']);
  const x = { monD: '2027-04' }; c.fiveAhead_(x, '2027-03-31'); eq(x.mon, undefined, 'раз на місяць'); const y = { mon: { ym: '2027-04' }, monD: '2027-04' }; c.fiveAhead_(y, '2027-04-02'); eq(y.mon, undefined, 'місяць уже йде');
});

t('свята: з листопада раз на рік: бюджет на грудень рядком «Регулярних», скільки це на тиждень; у «Довіднику» лише в грудні, і ваше число туди повертається; 0: без нього', () => {
  const env = setup({ at: '2027-11-04', start: '2027-11-01' }), c = env.ctx, L = GL(env), row = () => { for (let r = L.q; r < L.q + 8; r++) if (/^xmas\|/.test(String(G(env).getRange(r, 6).getValue()))) return r; return 0; };
  const D = env.ss.getSheetByName('Довідник'), gift = 5 + D.getRange('A5:A84').getValues().findIndex(r => r[0] === 'Подарунки'), F6 = () => D.getRange(gift, 6).getValue(), sync = k => { kit.freeze(env, at(k)); c.regPlansSync_(env.ss); kit.recalc(env); }; D.getRange(gift, 6).setValue(600); sync('2027-11-04');
  kit.freeze(env, at('2027-11-05', '18:05')); c.fiveIfDue_(env.ss); const r = row(), s0 = state(env); eq(sp(G(env).getRange(r, 1).getValue()), '🎄 Свята\nскільки на подарунки, стіл і поїздку? 0: не треба'); const x = G(env).getRange(r, 2); x.setValue(8000); c.mbsEdit({ range: x, source: env.ss }); kit.recalc(env); eq(state(env).why_.map(sp), ['бюджет «Свята 2027», 8 000 ₴']);
  eq([sp(G(env).getRange(r, 1).getValue()).split('\n')[1], five(env).xmas, five(env).holi], ['окремий бюджет на грудень: до 20.12 це 1 340 ₴ на тиждень', '2027', undefined]); const rule = c.regListAll_(env.ss).find(y => y.name === 'Свята 2027'); eq([rule.cat, rule.amt, rule.from, rule.to, rule.kind, rule.on], ['Подарунки', 8000, '2027-12-01', '2027-12-31', 'бюджет на місяць', true]);
  sync('2027-11-06'); const s1 = state(env); eq([F6(), s1.parts.must - s0.parts.must, s1.months[1].free, s0.months[1].free, s1.months[1].ended], [600, 8000, s0.months[1].free, s0.months[1].free, ['Свята 2027']]); assert.ok(s1.date > s0.date);
  eq(c.readJournal_(env.ss).filter(o => /^\[Бюджет\] Свята/.test(o.d)).reduce((a, o) => a + Number(o.b), 0), 8000); sync('2027-12-03'); eq(F6(), 8000); sync('2028-01-03'); eq(F6(), 600);
  eq([c.xmasAsk_('2027-10-31', ''), c.xmasAsk_('2027-11-01', ''), c.xmasAsk_('2027-12-20', '2026'), c.xmasAsk_('2027-12-21', ''), c.xmasAsk_('2027-11-20', '2027')], ['', '2027', '2027', '', '']);
  const no = setup({ at: '2027-11-05', start: '2027-11-01' }); eq([no.ctx.xmasPut_(no.ss, '2027', 0).text, five(no).xmas, no.ctx.regListAll_(no.ss).filter(y => y.name).length, no.ctx.xmasPut_(no.ss, '2027', 'багато').ok], ['цього року без окремого бюджету', '2027', 5, false]);
});

t('п\'ятниця й день доходу з кількома цілями: «Поруч: …» з датами, вільне за частками; зібралась друга: тихо радіємо; «➕ Платіж»: разове наступного місяця рухає дату, нинішнього: лише коли картки не вистачить', () => {
  const env = setup({ bot: true, more: [['Відпочинок', 40000, 25, '']] }), c = env.ctx, s = state(env); assert.ok(/Поруч: Відпочинок: жовтень 2027\./.test(sp(c.fiveText_(s, five(env), 0, 'x', 0))), sp(c.fiveText_(s, five(env), 0, 'x', 0)));
  const I = o => sp(c.incText_(Object.assign({ sum: 26000, next: '2027-04-07', must: 0, life: 0, res: 0, free: 3010, goal: 'Дім' }, o))); eq([I({ all: s.all }), I({ all: [] })], ['💰 Прийшло 26 000 ₴. До 07.04: На цілі можна 3 010 ₴: Дім 2 260 ₴, Відпочинок 750 ₴.', '💰 Прийшло 26 000 ₴. До 07.04: На мету «Дім» можна 3 010 ₴.']);
  edit(env, ['m0', 3], 40000); assert.ok(env.tg.some(x => x === '🎉 Відпочинок: зібрано! Її частка йде іншим цілям.'), env.tg.join('|'));
  const f = c.goalFacts_(env.ss), one = (o, key, cat, sum) => c.goalOne_(Object.assign({}, f, { end: 5000, room: {}, onesBy: {} }, o), key, cat, sum); eq([one({}, '2027-04-10', 'Подарунки', 2000), one({ room: { 'Подарунки': 1500 }, onesBy: { '2027-04|Подарунки': 1000 } }, '2027-04-10', 'Подарунки', 2000), one({}, '2027-04-10', '', -700)], [{ ones: [{ ym: '2027-04', sum: -2000 }] }, { ones: [{ ym: '2027-04', sum: -1500 }] }, { ones: [{ ym: '2027-04', sum: 700 }] }]);
  eq([one({}, '2027-03-20', '', 4000), one({}, '2027-03-20', '', 7000), one({ end: -1000 }, '2027-03-20', '', 700), one({ end: -1000 }, '2027-03-20', '', -400), one({ end: null }, '2027-03-20', '', 700)], [{ once: 0 }, { once: -2000 }, { once: -700 }, { once: 400 }, { once: -700 }]);
});

t('усі борги одним рядком: ліміт, банк, люди, скільки коштують на місяць; невідомий залишок названо, а не вигадано; боргів немає: рядка не видно', () => {
  const env = setup({ reg: [DEBT, ['Каса', 'Кредит / розстрочка', 1100, 12, 'щомісяця', '2026-12-12', '', '', 'так', '', 'розстрочка', '', 130], ['Сусід', 'Повернення боргу', 1430, 14, 'щомісяця', '2027-03-14', '', '', 'так', '', 'позика: я винен', 4290, 0]],
    rows: [['2027-03-04', 310, 'Комісії й відсотки банку', 'відсотки', FACT, -310], ['2027-01-20', 990, 'Комісії й відсотки банку', 'давня', FACT, -990]] }), c = env.ctx, L = GL(env), text = () => sp(cell(env, 'owe', 1).getValue());
  eq([text(), shown(env, L.owe)], ['💳 Усі борги разом: 20 290 ₴ (частинами й кредити 16 000 ₴, людям 4 290 ₴). Ще 1 без «Лишилось»: його тут немає. Комісії й відсотки: ≈ 440 ₴ на місяць.', true]);
  const f = c.goalFacts_(env.ss); assert.ok(/^💳 Усі борги разом: 32 290 ₴ \(ліміт 12 000 ₴, частинами/.test(sp(c.goalOwe_(Object.assign({}, f, { limit: 12000 }))))); eq(sp(c.goalOwe_(Object.assign({}, f, { lines: [], limit: 700, src: { rows: [] } }))), '💳 Усі борги разом: 700 ₴.');
  const no = setup(); eq([sp(cell(no, 'owe', 1).getValue()), shown(no, L.owe)], ['', false]);
});

t('крок 64 на таблиці з 0.10.0: блоки сховані, вписане, запас і галочка роботи на місці, дата та сама; удруге нічого', () => {
  const env = setup({ res: { resHave: 1100, resPer: 900 } }), c = env.ctx, L = GL(env), g = G(env), d = state(env).date, v = g.getRange(L.resHead, 1, 45, 2).getValues();
  g.getRange(L.m0, 1, 70, 2).breakApart(); g.getRange(L.m0, 1, 70, 2).clearDataValidations(); g.getRange(L.m0, 1, 70, 2).setValues(Array.from({ length: 70 }, (x, i) => v[i] || ['', '']));      // будова 0.10.0: одразу «Запас»
  eq(c.goalLaid_(g), false); env.docProps.setProperty('schema_v', '63'); const r = c.schemaRun_(env.ss); eq([r.rep.err, r.rep.steps.filter(x => x.lines[0] !== 'уже було').map(x => x.v)], ['', [64]]);
  eq([cell(env, 'name').getValue(), cell(env, 'sum').getValue(), cell(env, 'resHave').getValue(), cell(env, 'resPer').getValue(), cell(env, 'work').getValue(), shown(env, L.m0), cell(env, 'moreAdd').getValue(), state(env).date], ['Дім', 90000, 1100, 900, '💼 Є друга робота чи замовлення: вести окремо', false, '➕ Ще одна мета', d]); eq(c.schemaRun_(env.ss).ran, false);
});

console.log(n + ' tests passed');
