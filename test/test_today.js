// Прогноз і шапка (0.5.28, блок 4). B-38: кілька платежів однієї категорії зменшують план, коли в категорії одне правило без «Назви в банку»;
// план з минулою датою рахується сьогоднішнім днем (період «моїх», «Дні», місяць) і стоїть угорі журналу. B-39: темп «як зараз» без оплат за планами.
// B-40: шапка «💳 У Mono гг:хх» з цифрою як у застосунку банку, «Борг за лімітом», імпорт ще й о 08:45. Дані вигадані. «Зараз» застигло на 24.03.2027.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock');
const kit = require('./perfkit');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const K = (c, s) => vm.runInContext(s, c);
const eq = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const TZ = 'Europe/Kiev', FACT = '✅ факт', DRAFT = '🏦 чернетка', REG = '🔁 план регулярний', DONE = '☑ план виконано';
const UTIL = 'Комуналка', SUBS = 'Підписки', FEE = 'Комісії й відсотки банку', ANY = 'усі платежі категорії';
const NOW = Date.parse('2027-03-24T10:00:00+02:00'), TODAY = '2027-03-24', HZ = '2027-04-30';

function setup() {
  const env = makeEnv();
  kit.freeze(env, NOW);
  env.ss.insertSheet('Аркуш1');
  env.ctx.setupTemplate();
  return env;
}
const base = setup(), C = base.ctx, TYPES = C.catTypes_(base.ss);
const rule = o => Object.assign({ i: 0, name: 'Комуналка тест', cat: UTIL, amt: 3000, day: 18, per: 'щомісяця', from: '', to: '', who: '', on: true, bank: '' }, o);
const row = o => Object.assign({ row: 100, key: '', d: '', e: FACT, b: 0, c: UTIL, g: '', blank: false, bank: ['', '', '', '', '', ''], ajKey: '' }, o);
const pay = (r, key, b, desc, o) => row(Object.assign({ row: r, key: key, b: b, d: desc, bank: ['op' + r, desc, -b, 4900, '', ''] }, o || {}));
const planRow = (r, name, key, b, c, o) => row(Object.assign({ row: r, key: key, b: b, c: c || UTIL, d: '[Регулярний] ' + name + ': ' + key.slice(5, 7) + '.' + key.slice(0, 4), e: REG }, o || {}));
const KEY3 = '[Регулярний] Комуналка тест: 03.2027', KEY4 = '[Регулярний] Комуналка тест: 04.2027';
const W = (rules, rows, today) => C.regWanted_(rules, rows, today || TODAY, HZ, TYPES);
const bills = () => [pay(201, '2027-03-19', 640, 'Газ тест'), pay(202, '2027-03-19', 410.5, 'Світло тест'), pay(203, '2027-03-19', 95, 'Вода тест'), pay(204, '2027-03-19', 60.3, 'Сміття тест')];   // разом 1 205,80

t('B-38: кілька платежів категорії в один день різним отримувачам (правило в категорії одне, без «Назви в банку»): вивчаємо «усі платежі категорії», план на залишок', () => {
  const p = planRow(160, 'Комуналка тест', '2027-03-18', 3000);
  const w = W([rule()], [p].concat(bills()));
  assert.strictEqual(w.state[0].learn, ANY, 'у «Назву в банку»: усі платежі категорії');
  const m = w.want.find(x => x.key === KEY3);
  assert.ok(m, 'план березня лишається: ' + JSON.stringify(w.want));
  assert.strictEqual(m.amount, 1794.2, 'на залишок: 3 000 − 1 205,80');
  assert.strictEqual(m.date, '2027-03-18', 'дата плану та сама: прострочений рахують формули, рядок не переїжджає');
  assert.ok(w.paid.indexOf(KEY3) < 0 && !w.done.length, 'місяць не закрито');
  eq([w.state[0].over, w.state[0].got, w.state[0].gotN, w.state[0].gotOf], ['2027-03-18', 1205.8, 4, 3000]);
  assert.ok(/прострочено 18\.03 \(сплачено 1 206 ₴ з 3 000 ₴\)/.test(C.regStateText_(rule(), w.state[0], TODAY, HZ, [])), C.regStateText_(rule(), w.state[0], TODAY, HZ, []));
  eq(w.part, [{ key: KEY3, got: 1205.8, n: 4, of: 3000 }], 'для підказки на рядку плану');
  eq(w.used.map(u => [u.row, u.amt]), [[201, 640], [202, 410.5], [203, 95], [204, 60.3]], 'ці факти вже в плані (для темпу «як зараз»)');
  // позначка вже стоїть: і один платіж раніше (у місяці плану) зменшує план, план на залишок стоїть на своїй даті
  const early = W([rule({ bank: ANY })], [pay(205, '2027-03-05', 700, 'Газ тест')], '2027-03-10');
  eq(early.want.map(x => [x.key, x.date, x.amount]), [[KEY3, '2027-03-18', 2300], [KEY4, '2027-04-18', 3000]]);
  assert.ok(C.regAny_(' Усі платежі категорії ') && !C.regAny_('Газ тест') && !C.regAny_(''));
  // позначки немає й платіж один (чи два одному отримувачу, чи в різні дні): це ще не «платежі категорії», план цілий
  const lone = [[pay(205, '2027-03-05', 700, 'Газ тест')], [pay(205, '2027-03-05', 700, 'Газ тест'), pay(206, '2027-03-05', 90, 'Газ тест')],
    [pay(205, '2027-03-05', 700, 'Газ тест'), pay(206, '2027-03-07', 90, 'Вода тест')]].map(f => W([rule()], f, '2027-03-10'));
  lone.forEach(x => { eq(x.want.map(y => y.amount), [3000, 3000]); assert.ok(!x.state[0].learn && !x.part.length && !x.used.length); });
  eq([C.regSession_(bills()), C.regSession_([pay(1, '2027-03-05', 5, 'Газ тест'), pay(2, '2027-03-05', 6, 'Газ тест')]), C.regSession_([])], [true, false, false]);
  eq([early.state[0].over, early.state[0].got], ['', 700]);
  assert.ok(/сплачено 700 ₴ з 3 000 ₴; наступний 18\.03/.test(C.regStateText_(rule({ bank: ANY }), early.state[0], '2027-03-10', HZ, [])), C.regStateText_(rule({ bank: ANY }), early.state[0], '2027-03-10', HZ, []));
});

t('B-38: разом від 75 % плану: місяць сплачено, факт = сума всіх платежів категорії у вікні місяця; єдиний платіж ±25 % разом з дрібними теж', () => {
  const more = bills().concat([pay(206, '2027-03-20', 1100, 'Опалення тест')]);                       // 2 305,80: 76,9 %
  let w = W([rule()], [planRow(160, 'Комуналка тест', '2027-03-18', 3000)].concat(more));
  assert.ok(w.paid.indexOf(KEY3) >= 0 && !w.want.some(x => x.key === KEY3));
  eq(w.done, [{ key: KEY3, rule: 0, plan: 3000, fact: 2305.8, date: '2027-03-20' }]);
  assert.strictEqual(w.state[0].over, '', 'не прострочено');
  assert.strictEqual(w.used.length, 5);
  // один платіж у межах ±25 % (як і раніше закриває сам) і ще два дрібні: у факті всі три; вчимо не отримувача, а «усі платежі категорії»
  w = W([rule()], [pay(210, '2027-03-17', 2600, 'Газ тест'), pay(211, '2027-03-17', 310, 'Світло тест'), pay(212, '2027-03-21', 88, 'Вода тест')]);
  eq(w.done, [{ key: KEY3, rule: 0, plan: 3000, fact: 2998, date: '2027-03-21' }]);
  assert.strictEqual(w.state[0].learn, ANY, 'кілька різних отримувачів за раз: не «Газ тест»');
  // єдиний платіж категорії в історії: як і раніше, отримувач запам'ятовується
  w = W([rule()], [pay(213, '2027-03-17', 2900, 'Газ тест')]);
  eq([w.done.length, w.state[0].learn], [1, 'Газ тест']);
  // у категорії бували й інші отримувачі (минулі місяці): не вчимо, хоч цього місяця платіж один
  w = W([rule()], [pay(214, '2027-03-17', 2900, 'Газ тест'), pay(215, '2027-01-19', 400, 'Світло тест')]);
  eq([w.done.length, !!w.state[0].learn], [1, false]);
});

t('B-38: не частини: у категорії два правила; правило з отримувачем у «Назві в банку»; платіж, більший за план на чверть; надходження; чужий тег; «не для цього плану»', () => {
  const p = () => planRow(160, 'Комуналка тест', '2027-03-18', 3000), any = () => rule({ bank: ANY });
  const full = w => w.paid.indexOf(KEY3) < 0 && !w.want.some(x => x.key === KEY3 && x.amount !== 3000) && !w.part.length && !w.done.length;   // план березня цілий
  assert.ok(full(W([rule(), rule({ i: 1, name: 'Домофон тест', amt: 90, day: 2 })], [p()].concat(bills()))), 'два правила категорії: як і раніше, лише ±25 % чи назва');
  assert.ok(full(W([any(), rule({ i: 1, name: 'Домофон тест', amt: 90, day: 2 })], [p()].concat(bills()))), 'два правила категорії: і позначка не діє');
  assert.ok(full(W([rule(), rule({ i: 1, name: 'Комуналка бюджет', amt: 900, budget: true, kind: 'бюджет на місяць' })], [p()].concat(bills()))), 'бюджет тієї ж категорії: теж не одне');
  assert.ok(!full(W([rule(), rule({ i: 1, name: 'Домофон тест', amt: 90, day: 2, on: false })], [p()].concat(bills()))), 'вимкнене друге правило не заважає');
  assert.ok(!full(W([any()], [p(), pay(203, '2027-03-19', 95, 'Вода тест')])), 'з позначкою: і один платіж частина');
  assert.ok(full(W([rule({ bank: 'Газ тест' })], [p(), pay(203, '2027-03-19', 95, 'Вода тест'), pay(204, '2027-03-19', 60.3, 'Сміття тест')])), 'правило знає свого отримувача: чужі платежі не його частини');
  assert.ok(full(W([any()], [p(), pay(220, '2027-03-19', 3800, 'Ремонт тест')])), 'більше за план на чверть: це щось інше');
  assert.ok(full(W([any()], [p(), pay(221, '2027-03-19', 640, '[Регулярний] Інше правило: 03.2027 · Газ тест')])), 'тег іншого правила');
  assert.ok(full(W([any()], [p(), pay(222, '2027-03-19', 640, 'Газ тест · 🚫 не план «Комуналка тест: 03.2027»')])), 'ви сказали: не для цього плану');
  assert.ok(full(W([any()], [p(), pay(223, '2027-03-19', 640, 'Газ тест', { e: 'план' })])), 'план не факт');
  // «Комісії й відсотки банку»: позначку сама не вивчає (комісії різні й випадкові), і «Комісія за грейс» теж
  const fees = [pay(224, '2027-03-19', 40, 'Комісія · Олена К.', { c: FEE }), pay(225, '2027-03-19', 35, 'Комісія · Ігор Тестенко', { c: FEE })];
  const fw = C.regWanted_([rule({ name: 'Обслуговування тест', cat: FEE, amt: 200 })], fees, TODAY, HZ, TYPES);
  assert.ok(!fw.state[0].learn && !fw.part.length && !fw.used.length, 'комісії не складаємо');
  // надходження частинами не складаємо: зарплата й далі «будь-яка сума ±5 днів»
  const inc = rule({ name: 'ЗП тест', cat: 'Зарплата', amt: 30000 });
  const w = C.regWanted_([inc], [row({ row: 230, key: '2027-03-18', b: 9100, c: 'Зарплата' })], TODAY, HZ, TYPES);
  assert.ok(w.paid.indexOf('[Регулярний] ЗП тест: 03.2027') >= 0 && !w.part.length);
});

t('B-38: вікно місяця: від початку місяця плану до початку вікна наступного; пізній платіж зменшує ще відкритий план, а платіж із вікна квітня йде квітню', () => {
  const p = planRow(160, 'Комуналка тест', '2027-03-18', 3000);
  // 20.03 (у межах 5 днів) і 25.03 (пізніше): обидва березню, доки план відкритий
  let w = W([rule({ bank: ANY })], [p, pay(201, '2027-03-20', 640, 'Газ тест'), pay(202, '2027-03-25', 410, 'Світло тест')], '2027-03-26');
  eq(w.want.filter(x => x.key === KEY3).map(x => x.amount), [1950]);
  // 28.03: уже вікно квітневого плану (з 27.03: перше число місяця мінус 5 днів): березень лишається як був, квітень менший
  w = W([rule({ bank: ANY })], [p, pay(201, '2027-03-20', 640, 'Газ тест'), pay(203, '2027-03-28', 480, 'Вода тест')], '2027-03-29');
  eq(w.want.map(x => [x.key, x.amount]), [[KEY3, 2360], [KEY4, 2520]]);
  // торішній платіж категорії нічого не зменшує
  w = W([rule({ bank: ANY })], [p, pay(204, '2027-02-19', 2800, 'Газ тест')]);
  assert.ok(!w.part.length && w.paid.indexOf(KEY3) < 0 && !w.want.some(x => x.key === KEY3), 'план березня як був');
});

t('B-38: платежі минулого місяця не дістаються плану цього місяця, хоч «раніше, від зарплати» сягає аж туди (і для звичайного «±25 %»)', () => {
  const NOW2 = '2027-04-12', HZ2 = '2027-05-31';
  // березень закрито вашим «☑» (сплачено 1 205,80), квітневий план 18.04 у періоді від зарплати 10.03: його «раніше» починається 05.03
  const mar = row({ row: 160, key: '2027-03-18', b: 3000, d: KEY3 + ' · ✓ факт 19.03.2027 · 1 206 ₴ · ваш ☑', e: DONE });
  const apr = planRow(161, 'Комуналка тест', '2027-04-18', 3000, UTIL, { ajKey: '2027-03-10' });
  let w = C.regWanted_([rule({ bank: ANY })], [mar, apr].concat(bills()), NOW2, HZ2, TYPES);
  eq(w.want.filter(x => x.key === KEY4).map(x => x.amount), [3000], 'квітень цілий');
  eq([w.part, w.done.map(x => [x.key, x.fact])], [[], [[KEY3, 1205.8]]]);
  // квітневий платіж 08.04 зменшує квітень, березневі лишаються березню
  w = C.regWanted_([rule({ bank: ANY })], [mar, apr, pay(240, '2027-04-08', 700, 'Газ тест')].concat(bills()), NOW2, HZ2, TYPES);
  eq(w.want.filter(x => x.key === KEY4).map(x => x.amount), [2300]);
  // звичайне правило без позначки: березневий платіж 19.03 (закрив березень) не закриває ще й квітень «раніше, у періоді від зарплати»
  const rent = rule({ name: 'Оренда тест', cat: 'Оренда житла', amt: 9400, bank: 'Олена К.' });
  const rows = [row({ row: 170, key: '2027-03-18', b: 9400, c: 'Оренда житла', d: '[Регулярний] Оренда тест: 03.2027 · ✓ факт 19.03.2027 · 9 400 ₴', e: DONE }),
    planRow(171, 'Оренда тест', '2027-04-18', 9400, 'Оренда житла', { ajKey: '2027-03-10' }), pay(172, '2027-03-19', 9400, 'Олена К.', { c: 'Оренда житла' })];
  w = C.regWanted_([rent], rows, NOW2, HZ2, TYPES);
  assert.ok(w.paid.indexOf('[Регулярний] Оренда тест: 04.2027') < 0 && w.want.some(x => x.key === '[Регулярний] Оренда тест: 04.2027' && x.amount === 9400), JSON.stringify([w.paid, w.want]));
  // і на місяць глибше: прострочений березневий план (період від зарплати 10.02) не закриває лютневий платіж 19.02, яким закрито лютий
  const rows2 = [row({ row: 185, key: '2027-02-18', b: 9400, c: 'Оренда житла', d: '[Регулярний] Оренда тест: 02.2027 · ✓ факт 19.02.2027 · 9 400 ₴', e: DONE }),
    planRow(186, 'Оренда тест', '2027-03-18', 9400, 'Оренда житла', { ajKey: '2027-02-10' }), pay(187, '2027-02-19', 9400, 'Олена К.', { c: 'Оренда житла' })];
  w = C.regWanted_([rent], rows2, NOW2, HZ2, TYPES);
  assert.ok(w.paid.indexOf('[Регулярний] Оренда тест: 03.2027') < 0 && w.state[0].over === '2027-03-18', JSON.stringify([w.paid, w.state[0]]));
  // минулий місяць без плану в журналі (рядок ви видалили): у «Стані» його частин немає
  w = C.regWanted_([rule({ bank: ANY })], [apr].concat(bills()), NOW2, HZ2, TYPES);
  eq([w.state[0].got || 0, w.want.filter(x => x.key === KEY4).map(x => x.amount)], [0, [3000]]);
});

t('B-38: ваш «☑ план виконано» на залишку: місяць виконано фактом = сплачене (для «📏 План і факт»), позначка «ваш ☑» лишається; платежі зникли: знову просто ваш «☑»', () => {
  const hand = row({ row: 160, key: '2027-03-18', b: 1794.2, d: KEY3, e: DONE });
  let w = W([rule()], [hand].concat(bills()));
  assert.ok(w.paid.indexOf(KEY3) >= 0 && !w.want.some(x => x.key === KEY3));
  eq(w.done, [{ key: KEY3, rule: 0, plan: 3000, fact: 1205.8, date: '2027-03-19' }]);
  eq(w.hand, []);
  // після синхронізації рядок уже з «✓ факт … · ваш ☑»: наступного разу те саме, без гойдалки
  const noted = row({ row: 160, key: '2027-03-18', b: 3000, d: KEY3 + ' · ✓ факт 19.03.2027 · 1 206 ₴ · ваш ☑', e: DONE });
  w = W([rule()], [noted].concat(bills()));
  eq([w.done.length, w.hand.length, w.want.some(x => x.key === KEY3)], [1, 0, false]);
  // платежі видалили: «✓ факт» з рядка знімається, ваш «☑» лишається, план не повертається (позначка вже у «Назві в банку»)
  w = W([rule({ bank: ANY })], [noted]);
  eq([w.done.length, w.hand, w.paid.indexOf(KEY3) >= 0, w.want.some(x => x.key === KEY3)], [0, [KEY3], true, false]);
});


/* ---------- у таблиці ---------- */

function table() {
  const env = setup();
  env.ss.getSheetByName('Регулярні').getRange('A5:V54').clearContent();
  return env;
}
const D = (env, k) => env.Utilities.parseDate(k, TZ, 'yyyy-MM-dd'), reg = env => env.ss.getSheetByName('Регулярні'), jr = env => env.ss.getSheetByName('Журнал');
const put = (env, x) => { const i = reg(env).getRange('A5:A54').getValues().findIndex(r => !r[0]);
  reg(env).getRange(5 + i, 1, 1, 16).setValues([[x.name, x.cat, x.amt, x.day, 'щомісяця', x.from ? D(env, x.from) : '', '', '', 'так', '', x.kind || '', x.total || '', '', x.bank || '', '', '']]); };
/** Рядки журналу: [дата, сума, категорія, коментар, статус, опис банку, MCC]. */
function journal(env, rows) {
  const at = env.ctx.readJournal_(env.ss).find(o => o.blank).row;
  jr(env).getRange(at, 1, rows.length, 5).setValues(rows.map(r => [D(env, r[0]), r[1], r[2], r[3], r[4]]));
  rows.forEach((r, i) => { if (r[5]) jr(env).getRange(at + i, 25, 1, 4).setValues([['x' + at + i, r[5], -r[1], r[6] || 4900]]); });
  kit.recalc(env);
}
const sync = env => { env.ctx.regPlansSync_(env.ss); kit.recalc(env); };
const JR = env => env.ctx.readJournal_(env.ss).filter(o => !o.blank);
const state = (env, name) => String(reg(env).getRange('A5:J54').getValues().find(r => String(r[0]) === name)[9]);
const BILLS = [['2027-03-19', 640, UTIL, 'Газ тест', FACT, 'Газ тест'], ['2027-03-19', 410.5, UTIL, 'Світло тест', FACT, 'Світло тест'], ['2027-03-19', 95, UTIL, 'Вода тест', FACT, 'Вода тест'],
  ['2027-03-19', 60.3, UTIL, 'Сміття тест', FACT, 'Сміття тест']];

t('B-38 у таблиці: план на залишок з підказкою «◔ сплачено … з …», дата плану та сама; ваш «☑»: факт у рядку й у «📏 План і факт», другий запуск нічого не міняє', () => {
  const env = table(), c = env.ctx;
  put(env, { name: 'Комуналка тест', cat: UTIL, amt: 3000, day: 18 });
  journal(env, [['2027-03-18', 3000, UTIL, KEY3, REG]].concat(BILLS));
  sync(env);
  let p = JR(env).find(o => o.d === KEY3);
  eq([p.key, p.b, p.e, String(p.bank[1])], ['2027-03-18', 1794.2, REG, '◔ сплачено 1 206 ₴ з 3 000 ₴ (4 платежі): це все за місяць? «☑ план виконано»']);
  assert.ok(/⚠️ прострочено 18\.03 \(сплачено 1 206 ₴ з 3 000 ₴\); наступний 18\.04/.test(state(env, 'Комуналка тест')), state(env, 'Комуналка тест'));
  assert.strictEqual(String(reg(env).getRange('N5').getValue()), ANY, '«Назва в банку»: вивчено «усі платежі категорії»');
  eq(c.regsForBank_(env.ss)['Комуналка тест'], { bank: '', any: true }, 'для імпорту це не отримувач');
  eq(JR(env).filter(o => o.c === UTIL && o.e === FACT).map(o => o.d).sort(), ['Вода тест', 'Газ тест', 'Світло тест', 'Сміття тест'], 'коментарі платежів не чіпаємо');
  assert.strictEqual(env.ss.getSheetByName('Дні').getRange('E3').getValue(), 1205.8, 'у темп «як зараз» ці платежі не йдуть (B-39)');
  // «☑ план виконано» на залишку
  jr(env).getRange(p.row, 5).setValue(DONE); kit.recalc(env); sync(env);
  p = JR(env).find(o => o.d.indexOf(KEY3) === 0);
  eq([p.b, p.e, p.d], [3000, DONE, KEY3 + ' · ✓ факт 19.03.2027 · 1 206 ₴ · ваш ☑']);
  eq(c.pfItems_(c.readJournal_(env.ss), TYPES).filter(x => x.name === 'Комуналка тест').map(x => [x.plan, x.fact, x.days]), [[3000, 1206, 1]]);
  const snap = JSON.stringify(JR(env).map(o => [o.key, o.b, o.c, o.d, o.e]));
  sync(env); sync(env);
  assert.strictEqual(JSON.stringify(JR(env).map(o => [o.key, o.b, o.c, o.d, o.e])), snap, 'без гойдалки між «ваш ☑» і «✓ факт»');
  assert.ok(/✓ цього місяця сплачено; наступний 18\.04/.test(state(env, 'Комуналка тест')), state(env, 'Комуналка тест'));
  // ще один платіж того ж місяця: факт у виконаному рядку оновлюється
  journal(env, [['2027-03-22', 1100, UTIL, 'Опалення тест', FACT, 'Опалення тест']]); sync(env);
  assert.strictEqual(JR(env).find(o => o.d.indexOf(KEY3) === 0).d, KEY3 + ' · ✓ факт 22.03.2027 · 2 306 ₴ · ваш ☑');
  // ви змінили суму правила: виконаний місяць лишається зі своєю сумою плану, наступний план уже з новою
  reg(env).getRange('C5').setValue(2600); sync(env);
  eq([JR(env).find(o => o.d.indexOf(KEY3) === 0).b, JR(env).find(o => o.d === KEY4).b], [3000, 2600]);
});

t('B-38 у таблиці: разом від 75 %: «☑ план виконано» сам, підказки немає, у «Назві в банку» не один з отримувачів, а «усі платежі категорії»', () => {
  const env = table();
  put(env, { name: 'Комуналка тест', cat: UTIL, amt: 3000, day: 18 });
  journal(env, [['2027-03-18', 3000, UTIL, KEY3, REG]].concat(BILLS).concat([['2027-03-20', 1100, UTIL, 'Опалення тест', FACT, 'Опалення тест']]));
  sync(env);
  const p = JR(env).find(o => o.d.indexOf(KEY3) === 0);
  eq([p.b, p.e, p.d, String(p.bank[1] || '')], [3000, DONE, KEY3 + ' · ✓ факт 20.03.2027 · 2 306 ₴', '']);
  assert.strictEqual(String(reg(env).getRange('N5').getValue()), ANY, 'отримувачів кілька: не один з них, а «усі платежі категорії»');
  assert.ok(/✓ цього місяця сплачено/.test(state(env, 'Комуналка тест')));
});

t('B-38: план з минулою датою стоїть угорі сьогоднішніх рядків (дата та сама), виконаний і факти: за своєю датою; друге сортування нічого не міняє', () => {
  const c = base.ctx, today = TODAY;
  const r = (key, sum, cat, st, s) => ({ v: [key, sum, cat, '', st, '', '', ''], b: ['', '', '', '', '', ''], s: s, a: '', key: key });
  const rows = [r('2027-03-23', 10, 'A', FACT, 1), r('2027-03-12', 20, 'B', REG, 2), r('2027-04-02', 30, 'C', REG, 3), r('2027-03-24', 40, 'D', FACT, 4), r('2027-03-02', 50, 'E', 'план', 5),
    r('2027-03-12', 60, 'F', DONE, 6), r('2027-03-24', 70, 'G', REG, 7), r('2027-03-15', 80, 'H', '', 8)];
  for (let i = 0; i < 10; i++) rows.push({ v: ['', '', '', '', '', '', '', ''], b: ['', '', '', '', '', ''], s: '', a: '', key: '' });
  const o = c.planOrder_(rows, today, { now: 1e12, waitIncomplete: false });
  eq(o.map(x => x.v[1]), [30, '', '', '', '', 50, 20, 70, 40, 10, 80, 60], 'майбутнє · рядки для вводу · прострочені плани (старіший вище) · сьогодні · минуле');
  assert.strictEqual(c.planOrder_(o, today, { now: 1e12, waitIncomplete: false }), null, 'вдруге: нічого міняти');
});

t('B-38: формули: період прострочених планів нинішній (не для зарплати, що відкриває період), вхід у ліміт сьогодні, «Прогноз» з ⏰ і ◔; «Дні»: такі плани в сьогоднішньому дні', () => {
  const env = setup(), j = jr(env), days = env.ss.getSheetByName('Дні');
  const aj = j.getRange('AJ7').getFormula(), ak = j.getRange('AK7').getFormula(), k = j.getRange('K7').getFormula();
  assert.ok(aj.indexOf('IFERROR(IF(AND(AND(M7=1,A7<TODAY()),NOT(AND(N(\'Налаштування\'!$D$5)>0,R7="надходження",') > 0 &&
    aj.indexOf('INDEX(\'Головне\'!$B$1:$B$150,MATCH("Період «моїх»: ключ",\'Головне\'!$A$1:$A$150,0)),1/0),IF(N(\'Налаштування\'!$D$5)>0,IF(MAXIFS(') > 0 && aj.indexOf('AJ7') < 0, aj);
  assert.ok(/>=0\),IF\(AND\(M7=1,A7<TODAY\(\)\),TODAY\(\),A7\),""\),""\)$/.test(ak), ak);
  assert.ok(k.indexOf('TEXTJOIN(" · ",TRUE,IF(AND(M7=1,A7<TODAY()),"⏰ з "&TEXT(A7,"dd.mm")&", рахується сьогодні",""),') > 0 && /LEFT\(Z7,1\)="◔"/.test(k), k.slice(0, 200));
  assert.ok(/⏰ план з минулою датою: рахується сьогоднішнім днем/.test(j.notes.K4) && /◔ частину плану вже сплачено/.test(j.notes.K4), 'легенда');
  ['A', 'K'].forEach(col => assert.ok(j.cf.some(x => x.spec.formula === '=LEFT($K5)="⏰"' && x.spec.ranges.map(g => g.getA1Notation()).join() === col + '5:' + col + '3004'), 'колір ⏰: ' + col));
  const cfi = f => j.cf.findIndex(x => x.spec.formula === f);
  assert.ok(cfi('=LEFT($K5)="⏰"') < cfi('=$M5=1'), 'раніше за синій «план»');
  const dj = days.getRange('J8').getFormula(), dk = days.getRange('K8').getFormula();
  assert.strictEqual(dk, "=IF($A8=\"\",\"\",IF($A8<TODAY(),0,SUMIFS('Журнал'!$N$5:$N$3004,'Журнал'!$A$5:$A$3004,IF($A8=TODAY(),\"<=\"&$A8,$A8))-$J8-SUMIFS('Журнал'!$N$5:$N$3004,'Журнал'!$A$5:$A$3004," +
    "IF($A8=TODAY(),\"<=\"&$A8,$A8),'Журнал'!$I$5:$I$3004,\"Резерв\")))");
  assert.ok(/^=IF\(\$A8="","",IF\(\$A8<TODAY\(\),0,SUMIFS\('Журнал'!\$N\$5:\$N\$3004,'Журнал'!\$A\$5:\$A\$3004,IF\(\$A8=TODAY\(\),"<="&\$A8,\$A8\),'Журнал'!\$I\$5:\$I\$3004,"Надходження"\)\+/.test(dj), dj);
  // шапка: борги місяця теж без нижньої межі дати (модуль боргів увімкнено)
  env.ctx.modSet_(env.ss, 'debts', true); env.ctx.journalHeader_(env.ss);
  const k3 = j.getRange('K3').getFormula();
  assert.ok(/Борги цього місяця: ще /.test(k3) && k3.indexOf('"Борги",$A$5:$A$3004,"<="&EOMONTH(TODAY(),0))') > 0 && k3.indexOf('">="&(EOMONTH(TODAY(),-1)+1)') < 0, k3);
});

t('B-39: темп «як зараз» без оплат за планами: факти, що закрили чи зменшили плани, виконані раніше плани (за «✓ факт»), комісії грейсу й відсотки кредиту готівкою', () => {
  const c = base.ctx, rules = [rule(), rule({ i: 1, name: 'Хмарне сховище', cat: SUBS, amt: 340, day: 20 }), rule({ i: 2, name: 'Комісія за грейс', cat: FEE, amt: 900, day: 31 })];
  const rows = [
    planRow(160, 'Комуналка тест', '2027-03-18', 3000)].concat(bills()).concat([                 // 1 205,80: частини відкритого плану
    pay(301, '2027-03-20', 340, 'CLOUDTEST', { c: SUBS, bank: ['c1', 'CLOUDTEST', -340, 7372, '', ''] }),   // закриває «Хмарне сховище» цього місяця
    row({ row: 302, key: '2027-02-27', b: 330, c: SUBS, e: DONE, d: '[Регулярний] Хмарне сховище: 02.2027 · ✓ факт 26.02.2027 · 345 ₴' }),   // лютий: за текстом виконаного плану
    row({ row: 303, key: '2027-02-20', b: 345, c: SUBS, e: DONE, d: '[Регулярний] Хмарне сховище: 01.2027 · ✓ факт 20.02.2027 · 345 ₴' }),   // факт поза вікном 30 днів
    pay(304, '2027-03-02', 410, 'Комісія · Переказ на картку · 💳 грейс: з ліміту на свою картку й назад', { c: FEE }),
    pay(305, '2027-03-03', 77, 'Комісія · Олена К.', { c: FEE }),                                 // звичайна комісія: лишається в темпі
    pay(306, '2027-03-10', 520, 'Кав\'ярня тест', { c: 'Кафе й ресторани' }),
    pay(307, '2027-03-21', 95, 'Вода тест', { e: DRAFT }),                                         // чернетка: у темп і так не входить
    pay(308, '2027-03-24', 60, 'Газ тест')]);                                                     // сьогодні: поза вікном
  const w = C.regWanted_(rules, rows, TODAY, HZ, TYPES);
  assert.strictEqual(c.paceCovered_(rows, w, rules, TYPES, TODAY), 2300.8, '1 205,80 + 340 + 345 + 410');
  assert.strictEqual(c.paceCovered_(rows, w, rules.slice(0, 2), TYPES, TODAY), 1890.8, 'плану «Комісія за грейс» немає: комісії грейсу лишаються в темпі');
  // відсотки «Кредиту готівкою»: у плані боргу, доки позика відкрита
  const cash = rule({ i: 3, name: 'Кредит готівкою на 20 днів', cat: 'Кредит / розстрочка', amt: 2100, debt: true, kind: 'кредит', cash: 20, total: 2100, fee: 50, from: '2027-03-01', closed: '' });
  const intr = pay(310, '2027-03-21', 50, 'Списання процентів Кредит готівкою на 20 днів', { c: FEE, bank: ['i1', 'Списання процентів Кредит готівкою на 20 днів', -50, 6012, '', ''] });
  assert.strictEqual(c.paceCovered_([intr], { used: [] }, [cash], TYPES, TODAY), 50);
  assert.strictEqual(c.paceCovered_([intr], { used: [] }, [Object.assign({}, cash, { closed: '2027-03-22' })], TYPES, TODAY), 0, 'позику закрито: звичайна комісія');
  // формула темпу й клітинка
  const env = setup(), days = env.ss.getSheetByName('Дні');
  assert.strictEqual(days.getRange('B3').getFormula(), "=MAX(0,SUMIFS('Журнал'!$O$5:$O$3004,'Журнал'!$I$5:$I$3004,\"Витрати\",'Журнал'!$A$5:$A$3004,\">=\"&(TODAY()-30),'Журнал'!$A$5:$A$3004,\"<\"&TODAY())-N($E$3))/30");
  eq([days.getRange('D3').getValue(), days.getRange('E3').getValue()], ['з них оплати за планами «Регулярних» (пише скрипт; темп без них)', 0]);
  // стара таблиця (формула темпу без E3): клітинку не чіпаємо
  days.getRange('B3').setFormula("=SUMIFS('Журнал'!$O$5:$O$3004,'Журнал'!$I$5:$I$3004,\"Витрати\")/30"); days.getRange('E3').setValue('');
  assert.strictEqual(env.ctx.paceCoverSync_(env.ss, rows, w, rules, TYPES, TODAY), null);
  assert.strictEqual(days.getRange('E3').getValue(), '');
});

t('B-40: шапка: «💳 У Mono гг:хх» і цифра як у застосунку банку, «Борг за лімітом»; модуль ліміту вимкнено: без банку «На картці», як і було', () => {
  const env = setup(), c = env.ctx, j = jr(env);
  assert.ok(/"💳 У "&IF\(.+="Mono","Mono","банку"\)&" "&IF\(INT\('Банк'!\$B\$2\)=TODAY\(\),TEXT\('Банк'!\$B\$2,"hh:mm"\),TEXT\('Банк'!\$B\$2,"dd\.mm"\)\),"💳 З лімітом"\),"💳 На картці"\)$/.test(j.getRange('A2').getFormula()));
  assert.ok(/MATCH\("Доступно з лімітом"/.test(j.getRange('B2').getFormula()));
  eq([j.getRange('I2').getValue(), /MATCH\("Борг за лімітом зараз"/.test(j.getRange('J2').getFormula())], ['Борг за лімітом', true]);
  assert.ok(j.getRange('K3').getFormula().indexOf('борг за лімітом') < 0, 'у K3 борг більше не повторюється');
  c.modSet_(env.ss, 'credit', false); c.journalHeader_(env.ss);
  assert.ok(/,"💳 На картці"\),"💳 На картці"\)$/.test(j.getRange('A2').getFormula()), j.getRange('A2').getFormula());
  assert.strictEqual(j.getRange('B2').getFormula(), "=IFERROR(IF(N('Банк'!$B$2)>0,N(INDEX('Головне'!$B$1:$B$120,MATCH(\"Доступно з лімітом\",'Головне'!$A$1:$A$120,0)))," +
    "N(INDEX('Головне'!$B$1:$B$120,MATCH(\"На картці зараз\",'Головне'!$A$1:$A$120,0)))),\"\")");
  assert.strictEqual(j.getRange('I2').getValue(), 'Днів до зарплати');
});

t('B-40: імпорт за розкладом ще й о 08:45; у кого розклад уже був (три запуски), оновлюється сам з імпортом; вимкнений розклад не вмикається', () => {
  const env = setup(), c = env.ctx, imp = () => env.triggers.filter(x => x.getHandlerFunction() === 'mbsImport').map(x => x.spec.hour + ':' + x.spec.minute);
  eq([K(c, 'IMPORT_HOURS'), K(c, 'IMPORT_SLOTS')], [[8, 12, 18, 23], '08:45, 12:45, 18:45, 23:45']);
  assert.strictEqual(c.importSlotsFix_(TZ), false, 'розкладу немає: не вмикаємо');
  eq(imp(), []);
  [12, 18, 23].forEach(h => K(c, 'ScriptApp').newTrigger('mbsImport').timeBased().atHour(h).nearMinute(45).everyDays(1).inTimezone(TZ).create());
  K(c, 'ScriptApp').newTrigger('mbsImportRetry').timeBased().after(60000).create();
  assert.strictEqual(c.importSlotsFix_(TZ), true);
  eq(imp(), ['8:45', '12:45', '18:45', '23:45']);
  assert.strictEqual(env.triggers.filter(x => x.getHandlerFunction() === 'mbsImportRetry').length, 1, 'повтор після невдалої спроби не чіпаємо');
  assert.strictEqual(c.importSlotsFix_(TZ), false, 'уже як треба');
  assert.ok(c.cnHtml_(0).indexOf('Імпорт з банку щодня (08:45, 12:45, 18:45, 23:45)') > 0, 'панель «Підключення»');
});


t('B-38: план з минулою датою в порадах і тривогах як сьогоднішній: «що перенести», «мої закінчаться сьогодні», «що посунути перед розривом», ранковий рядок', () => {
  const c = base.ctx, A = '2027-03-07', B = '2027-03-28';
  const P = (key, b, cat, name, aj, o) => Object.assign({ row: 0, m: 1, key: key, b: b, c: cat, d: '[Регулярний] ' + name + ': ' + key.slice(5, 7) + '.' + key.slice(0, 4), e: REG, i: 'Витрати', r: '',
    ai: -b, aj: aj, s: 0, t: 0 }, o || {});
  // прострочений гнучкий план (18.03, після кроку його період нинішній: A) і план після сьогодні; період у мінусі, наступний у плюсі
  const rows = [{ row: 1, m: 0, key: '2027-03-08', b: 0, c: 'Зарплата', d: '', e: FACT, i: 'Надходження', ai: 0, aj: A, s: 860, t: 0 },
    P('2027-03-18', 1400, 'Розваги', 'Кіно тест', A, { row: 2, j: -540 }), P('2027-03-26', 290, 'Підписки', 'Хмарне сховище', A, { row: 3, j: -830 }),
    P(B, 30000, 'Зарплата', 'ЗП тест', B, { row: 4, i: 'Надходження', r: 'надходження', ai: 30000, j: 30000 })];
  const flex = o => o.c === 'Розваги';
  const mv = c.periodMoves_(rows, TODAY, flex, TZ);
  eq(mv.periods.map(p => [p.key, p.to, p.need, p.items.map(o => o.b)]), [[A, B, 830, [1400]]], 'прострочений план теж можна перенести на наступну зарплату');
  const al = c.planLimitAlert_(rows, TODAY, true, flex, TZ);
  assert.ok(/За планом «мої» закінчаться<\/b> сьогодні, 24\.03 \(«Кіно тест» 1 400 ₴\): до 28\.03 \(надходження 30 000 ₴\) з ліміту до 830 ₴\./.test(al), al);
  eq(c.gapMoves_(rows, TODAY, '2027-03-26', 1000, flex).moves.map(o => o.b), [1400], 'перед розривом: і прострочений');
  // ранковий рядок: скільки таких планів і на яку суму
  const env = table(), j = jr(env);
  journal(env, [['2027-03-18', 340, SUBS, '[Регулярний] Хмарне сховище: 03.2027', REG], ['2027-03-20', 410, 'Навчання', 'курс (мій план)', 'план'], ['2027-03-22', 95, 'Продукти', '[Бюджет] Їжа тест: тиждень з 22.03', REG]]);
  const r = env.ctx.buildMorning_(env.ss, {});
  assert.ok(r.alerts.some(a => /⏰ <b>Плани з минулою датою: 2<\/b> на 750 ₴ \(рахуються сьогоднішнім днем\): 18\.03 Хмарне сховище 340 ₴; 20\.03 Навчання 410 ₴\. Сплатили: «☑ план виконано»; ще ні: змініть дату; не треба: видаліть рядок\./.test(a)),
    r.alerts.join('\n'));
  // порядок на аркуші: обидва плани (і ваш «план») угорі сьогоднішніх рядків, дати ті самі
  env.ctx.sortCore_(env.ss);
  const top = JR(env).filter(o => env.ctx.isPlan_(o.e)).map(o => [o.key, o.b]);
  eq(top, [['2027-03-18', 340], ['2027-03-20', 410], ['2027-03-22', 95]]);
  assert.strictEqual(env.ctx.sortCore_(env.ss), false, 'вдруге порядок той самий');
});

t('крок 55 на таблиці версії 54: формули журналу, «Днів», «Головного», шапка, «Дані графіків», кольори; розклад імпорту цього користувача; звіт; вдруге нічого', () => {
  const env = kit.live(table()), c = env.ctx, ss = env.ss, j = jr(env), days = ss.getSheetByName('Дні'), main = ss.getSheetByName('Головне'), ch = ss.getSheetByName('Дані графіків');
  const step = K(c, 'STEPS').find(x => x.v === 55);
  assert.ok(step && K(c, 'schemaLast_()') >= 55);
  assert.strictEqual(step.done(ss), true, 'нова таблиця вже така: крок нічого не робить');
  // як у версії 54: старі формули в контрольних клітинках, стара шапка, без правил кольору ⏰
  const fx = K(c, 'journalFormulas_()'), old = {
    AJ: '=IF(OR(A{r}="",B{r}=""),"",' + K(c, "periodKeyF_('A{r}', 'Q{r}', 'IF(M{r}=1,' + PAY_ANY + ',' + PAY_ACTUAL + ')')") + ')',
    AK: '=IF(ISNUMBER(J{r}),IF(AND(J{r}<0,J{r}-IF(M{r}=1,N(AI{r}),N(S{r})-N(T{r}))>=0),A{r},""),"")',
    K: fx.K.replace('IF(AND(M{r}=1,A{r}<TODAY()),"⏰ з "&TEXT(A{r},"dd.mm")&", рахується сьогодні",""),', '').replace('IF(OR(LEFT(Z{r},1)="✎",LEFT(Z{r},1)="◔"),Z{r},"")', 'IF(LEFT(Z{r},1)="✎",Z{r},"")') };
  assert.ok(old.K !== fx.K && old.K.indexOf('⏰ з') < 0 && old.K.indexOf('◔') < 0);
  [5, 3004].forEach(r => ['AJ', 'AK', 'K'].forEach(col => j.getRange(col + r).setFormula(c.rowF_(old[col], r))));
  j.setConditionalFormatRules(j.getConditionalFormatRules().filter(x => { const b = x.getBooleanCondition && x.getBooleanCondition(); return !(b && String(b.getCriteriaValues()[0]) === '=LEFT($K5)="⏰"'); }));
  j.getRange('A2').setValue('💳 На картці'); j.getRange('I2').setValue('Комісія');
  days.getRange('B3').setFormula("=SUMIFS('Журнал'!$O$5:$O$3004,'Журнал'!$I$5:$I$3004,\"Витрати\",'Журнал'!$A$5:$A$3004,\">=\"&(TODAY()-30),'Журнал'!$A$5:$A$3004,\"<\"&TODAY())/30");
  days.getRange('K6').setFormula("=IF($A6=\"\",\"\",SUMIFS('Журнал'!$N$5:$N$3004,'Журнал'!$A$5:$A$3004,$A6)-$J6)"); days.getRange('D3:E3').clearContent();
  const lab = main.getRange('A1:A150').getValues().map(x => String(x[0])), mr = lab.indexOf('Місяць «моїх»: на кінець за планом') + 1, w = "'Журнал'!$A$5:$A$3004,\">=\"&B" + (mr - 1) + ",'Журнал'!$A$5:$A$3004,\"<=\"&EOMONTH(B" + (mr - 1) + ',0)';
  main.getRange(mr, 2).setFormula("=SUMIFS('Журнал'!$S$5:$S$3004," + w + ")-SUMIFS('Журнал'!$T$5:$T$3004," + w + ")+SUMIFS('Журнал'!$AI$5:$AI$3004," + w + ')');
  const keys = K(c, 'CH_KEYS'), po = keys.indexOf('planOut') + 2;
  ch.getRange(po, 2).setFormula("=SUMIFS('Журнал'!$AI$5:$AI$3004,'Журнал'!$A$5:$A$3004,\">=\"&$B$3,'Журнал'!$A$5:$A$3004,\"<\"&EDATE($B$3,1))");
  [12, 18, 23].forEach(h => K(c, 'ScriptApp').newTrigger('mbsImport').timeBased().atHour(h).nearMinute(45).everyDays(1).inTimezone(TZ).create());
  eq(c.today55Parts_(ss), { journal: false, colors: false, days: false, main: false, header: false, charts: false });
  // дані: правило з комуналкою і два плани з минулою датою
  put(env, { name: 'Комуналка тест', cat: UTIL, amt: 3000, day: 18 });
  journal(env, [['2027-03-18', 3000, UTIL, KEY3, REG], ['2027-03-21', 410, 'Навчання', 'курс (мій план)', 'план']].concat(BILLS));
  const before = JSON.stringify(JR(env).filter(o => !env.ctx.isPlan_(o.e)).map(o => [o.key, o.b, o.c, o.d, o.e]).sort());
  const out = step.auto(ss); kit.recalc(env);
  eq(c.today55Parts_(ss), { journal: true, colors: true, days: true, main: true, header: true, charts: true });
  assert.strictEqual(step.done(ss), true);
  [5, 3004].forEach(r => ['AJ', 'AK', 'K'].forEach(col => assert.strictEqual(j.getRange(col + r).getFormula(), c.rowF_(fx[col], r), col + r)));
  assert.strictEqual(j.getRange('AJ1700').getFormula(), c.rowF_(fx.AJ, 1700), 'усі рядки');
  eq([days.getRange('D3').getValue(), days.getRange('E3').getValue()], ['з них оплати за планами «Регулярних» (пише скрипт; темп без них)', 1205.8]);
  assert.ok(/-N\(\$E\$3\)\)\/30$/.test(days.getRange('B3').getFormula()) && days.getRange('K6').getFormula().indexOf('"<="&$A6') > 0);
  assert.ok(main.getRange(mr, 2).getFormula().indexOf("'Журнал'!$AI$5:$AI$3004,'Журнал'!$A$5:$A$3004,\"<=\"&EOMONTH(") > 0);
  assert.ok(/"💳 У "&/.test(j.getRange('A2').getFormula()) && j.getRange('I2').getValue() === 'Борг за лімітом');
  assert.ok(ch.getRange(po, 2).getFormula().indexOf('">="&') < 0);
  assert.ok(/усі платежі категорії/.test(reg(env).getRange(4, 14).getNote()), 'примітка «Назви в банку»');
  eq(env.triggers.filter(x => x.getHandlerFunction() === 'mbsImport').map(x => x.spec.hour), [8, 12, 18, 23]);
  assert.strictEqual(JSON.stringify(JR(env).filter(o => !env.ctx.isPlan_(o.e)).map(o => [o.key, o.b, o.c, o.d, o.e]).sort()), before, 'ваші записи (не плани) не змінились');
  const text = out.join('\n');
  assert.ok(/Зараз таких планів: 2 на 2 204 ₴: Комуналка тест 1 794 ₴ \(з 18\.03\); Навчання 410 ₴ \(з 21\.03\)\./.test(text), text);
  assert.ok(/«Регулярні», «Назва в банку» = «усі платежі категорії»: «Комуналка тест»\./.test(text) && /Так зараз: «Комуналка тест: 03\.2027»: сплачено 1 206 ₴ з 3 000 ₴, план на залишок 1 794 ₴\./.test(text), text);
  assert.ok(/ще й зранку: 08:45, 12:45, 18:45, 23:45\. Ваш розклад оновлено\./.test(text) && /«💳 У Mono гг:хх»/.test(text) && /темп тепер без оплат/.test(text), text);
  assert.ok(text.indexOf('\u2014') < 0, 'без довгого тире');
  // верх журналу: прострочені плани під рядками для вводу
  const plans = JR(env).filter(o => env.ctx.isPlan_(o.e) && o.key < TODAY).map(o => o.row), firstFact = JR(env).filter(o => !env.ctx.isPlan_(o.e)).map(o => o.row).sort((a, b) => a - b)[0];
  assert.ok(plans.length === 2 && plans.every(r => r < firstFact), 'прострочені плани вище за сьогоднішні й минулі рядки');
});

t('крок 55 на таблиці з боргами: журнал сортується всередині кроку (плани з минулою датою йдуть угору), а «✓ факт» виконаних планів, «Сплачено» й «Лишилось» боргів ті самі', () => {
  const env = kit.live(table()), c = env.ctx, ss = env.ss, DEBT = 'Кредит / розстрочка', step = K(c, 'STEPS').find(x => x.v === 55);
  put(env, { name: 'Комуналка тест', cat: UTIL, amt: 3000, day: 18 });
  put(env, { name: 'Навушники', cat: DEBT, amt: 900, day: 5, kind: 'частинами', total: 5400, from: '2026-12-05' });
  put(env, { name: 'Кавоварка', cat: DEBT, amt: 640, day: 6, kind: 'частинами', total: 3840, from: '2026-12-06' });
  journal(env, [['2027-03-07', 900, DEBT, '[Регулярний] Навушники: 03.2027 · Оплата частинами TECHNOMIX', FACT, 'TECHNOMIX'], ['2027-03-18', 3000, UTIL, KEY3, REG],
    ['2027-03-07', 640, DEBT, '[Регулярний] Кавоварка: 03.2027 · Оплата частинами HOMEMAX', FACT, 'HOMEMAX'], ['2027-03-05', 900, DEBT, '[Регулярний] Навушники: 03.2027', REG],
    ['2027-03-21', 410, 'Навчання', 'курс (мій план)', 'план'], ['2027-03-06', 640, DEBT, '[Регулярний] Кавоварка: 03.2027', REG]].concat(BILLS));
  sync(env);
  // запис у рядку для вводу: сортування в кроці поставить його над платежами боргів, і ті зсунуться на рядок нижче, кожен на місце сусіднього
  journal(env, [['2027-03-10', 77, 'Продукти', 'Їжа тест', FACT]]);
  const snap = () => ({ done: JR(env).filter(o => o.e === DONE).map(o => [o.key, o.b, o.d]).sort(),
    debts: reg(env).getRange('A5:R54').getValues().filter(r => r[10] === 'частинами').map(r => [r[0], r[16], r[17]]) });
  const was = snap();
  eq(was.done.map(x => x[2]), ['[Регулярний] Навушники: 03.2027 · ✓ факт 07.03.2027 · 900 ₴', '[Регулярний] Кавоварка: 03.2027 · ✓ факт 07.03.2027 · 640 ₴']);
  eq(was.debts, [['Навушники', 900, 4500], ['Кавоварка', 640, 3200]]);
  const order = () => JR(env).map(o => o.d).join('|'), o0 = order();
  step.auto(ss); kit.recalc(env);
  assert.ok(order() !== o0, 'крок пересортував журнал');
  eq(snap(), was, 'після кроку ті самі факти й залишки');
  sync(env); eq(snap(), was, 'і після наступної синхронізації');
});

t('крок 55 у загальному порядку: таблиця версії 54 оновлюється розкладом, нова таблиця одразу на останній версії', () => {
  const env = setup(), c = env.ctx;
  assert.strictEqual(Number(env.docProps.getProperty('schema_v')), K(c, 'schemaLast_()'));
  assert.ok(c.verCmp_(K(c, 'TEMPLATE_VERSION'), '0.5.28') >= 0 && c.verCmp_('0.10.0', '0.9.1') > 0);
  assert.ok(/⏰/.test(K(c, 'STEPS').find(x => x.v === 55).title));
});

console.log(n + ' тестів пройшло');
