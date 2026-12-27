// «🎯 Моя мета» (0.7.0): дата мети з «Регулярних», «що буде, якщо», борги без кінця, долари, банка, щоденник і зсув, картинка, панель, перенесення, крок 59.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock'), kit = require('./perfkit');
const K = (c, s) => vm.runInContext(s, c);
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const TZ = 'Europe/Kiev', GOAL = '🎯 Моя мета', LOG = 'Щоденник мети', FACT = '✅ факт', DRAFT = '🏦 чернетка', REG = '🔁 план регулярний', BOT = '123456789:' + 'A'.repeat(35);
const eq = (a, b, m) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), m);
const sp = s => String(s === null || s === undefined ? '' : s).replace(/\u00a0/g, ' ');
const at = (k, hm) => Date.parse(k + 'T' + (hm || '10:00') + ':00+02:00');
const D = (env, k) => env.Utilities.parseDate(k + ' 00:00:00', TZ, 'yyyy-MM-dd HH:mm:ss');
const FX = [{ currencyCodeA: 840, currencyCodeB: 980, rateBuy: 44.1, rateSell: 44.6 }, { currencyCodeA: 978, currencyCodeB: 980, rateBuy: 50.2, rateSell: 51.1 }, { currencyCodeA: 978, currencyCodeB: 840, rateBuy: 1.1, rateSell: 1.2 }];

// назва, категорія, сума, день, як часто, з, до, хто, увімкнено, (стан), вид, сума всього, комісія
const PAY = [['Зарплата тест', 'Зарплата', 31000, 7, 'щомісяця'], ['Аванс тест', 'Зарплата', 26000, 22, 'щомісяця'], ['Оренда тест', 'Оренда житла', 14300, 3, 'щомісяця'], ['Комуналка тест', 'Комуналка', 3100, 12, 'щомісяця']];
const debt = (name, amt, day, from, kind, total, fee) => [name, 'Кредит / розстрочка', amt, day, 'щомісяця', from, '', '', 'так', '', kind, total, fee === undefined ? 0 : fee];
const DEBTS = [debt('Телефон', 2300, 25, '2026-12-25', 'частинами', 13800), debt('Ноутбук', 3900, 17, '2026-11-17', 'розстрочка', 46800, 190), debt('Позика тест', 5200, 9, '2026-10-09', 'кредит', 62400)];
const food = v => ['Їжа тест', 'Продукти', v, 1, 'щомісяця', '', '', '', 'так', '', 'бюджет на місяць'];

/** Таблиця з правилами «Регулярних» (чистий аркуш без прикладів), «зараз» застигло. o: { at, reg, main, rows, fx (null: Mono не відповідає), jars } */
function setup(o) {
  o = o || {};
  const env = makeEnv({ promptText: BOT, mono: (url, q) => {
    if (/\/bank\/currency$/.test(url)) { env.fxCalls.push(q || {}); return env.fx ? { code: 200, body: env.fx } : { code: 429, body: 'Too many requests' }; }
    const m = url.match(/api\.telegram\.org\/bot[^/]+\/(\w+)(?:\?(.*))?$/);
    if (!m) return { code: 404, body: 'no' };
    const body = typeof q.payload === 'string' ? JSON.parse(q.payload) : null, p = Object.fromEntries(new URLSearchParams(m[2] || ''));
    if (env.tgFail && env.tgFail(m[1])) return { code: 502, body: { ok: false, description: 'down' } };
    env.tg.push({ m: m[1], text: sp(body && body.text), cap: sp(p.caption || ''), loud: body ? body.disable_notification === false : p.disable_notification !== 'true', titles: body ? [] : Object.keys(q.payload).map(k => q.payload[k].chart.spec.opts.title) });
    return { code: 200, body: { ok: true, result: {} } };
  } });
  env.fxCalls = []; env.tg = []; env.fx = o.fx === undefined ? FX : o.fx;
  kit.freeze(env, at(o.at || '2027-03-10'));
  env.ss.insertSheet('Аркуш1'); env.ctx.setupTemplate();
  env.ss.getSheetByName('Налаштування').getRange('B4').setValue(D(env, o.start || '2027-03-01'));
  rules(env, o.reg || []);
  if (o.main) main(env, o.main);
  if (o.rows) journal(env, o.rows);
  return env;
}
function rules(env, list) {
  const sh = env.ss.getSheetByName('Регулярні');
  sh.getRange(5, 1, 50, 9).setValues(Array.from({ length: 50 }, () => Array(9).fill(''))); sh.getRange(5, 11, 50, 6).setValues(Array.from({ length: 50 }, () => Array(6).fill('')));
  list.forEach((x, i) => {
    const row = x.concat(Array(16 - x.length).fill('')).map(v => (/^\d{4}-\d\d-\d\d$/.test(v) ? D(env, v) : v));
    if (row[8] === '') row[8] = 'так';
    sh.getRange(5 + i, 1, 1, 9).setValues([row.slice(0, 9)]); sh.getRange(5 + i, 11, 1, 6).setValues([row.slice(10, 16)]);
  });
}
/** «Пораховане» на «Головному» (макет формул не рахує). */
function main(env, vals) {
  const sh = env.ss.getSheetByName('Головне'), names = sh.getRange(1, 1, 120, 1).getValues().map(x => x[0]);
  Object.keys(vals).forEach(l => { const r = 1 + names.indexOf(l); assert.ok(r > 0, l); sh.put(r, 2, vals[l], sh.cell(r, 2).f); });
}
/** Рядки журналу: [дата, сума, категорія, коментар, статус, сума з банку]. */
function journal(env, rows) {
  const j = env.ss.getSheetByName('Журнал');
  rows.forEach((x, i) => { j.getRange(5 + i, 1, 1, 5).setValues([[D(env, x[0]), x[1], x[2], x[3], x[4]]]); if (x[5] !== undefined) j.getRange(5 + i, 25, 1, 3).setValues([['b' + i, x[3], x[5]]]); });
  kit.recalc(env);
}
const G = env => env.ss.getSheetByName(GOAL), GL = env => K(env.ctx, 'GL');
/** Вписати мету й «натиснути Enter». */
function goal(env, g) {
  const sh = G(env), L = GL(env);
  Object.keys(g).forEach(k => sh.getRange(L[k], 2).setValue(/^\d{4}-\d\d-\d\d$/.test(g[k]) ? D(env, g[k]) : g[k]));
  env.ctx.goalEdit_({ range: sh.getRange(L.name, 2, L.have - L.name + 1, 1) });
  return env;
}
const top = env => G(env).getRange('A1:A6').getValues().map(x => sp(x[0]));
const cell = (env, k) => G(env).getRange(GL(env)[k], 2);
const calc = env => G(env).getRange(GL(env).calc, 1, 7, 2).getValues().map(x => [x[0], x[1]]), road = env => G(env).getRange(GL(env).road, 1, 12, 2).getValues().filter(x => x[0]).map(x => x[0] + ': ' + sp(x[1]));
const state = env => JSON.parse(env.docProps.getProperty('goal_state')), cap = env => sp(env.ctx.goalTexts_(state(env)).cap);
const log = env => { const sh = env.ss.getSheetByName(LOG), k = sh.getLastRow(); return k < 2 ? [] : sh.getRange(2, 1, k - 1, 8).getValues().map(r => r.map(v => (Object.prototype.toString.call(v) === '[object Date]' ? env.Utilities.formatDate(v, TZ, 'yyyy-MM-dd') : sp(v)))); };

/* ---------- дрібне ---------- */

t('клітинки людською мовою: суми «20 000 $», «900 тис.», «1,2 млн», «20.000»; до коли: дата, «12.2028», «грудень 2028», «2028»; сміття не вгадуємо', () => {
  const c = makeEnv({}).ctx, S = x => { const r = c.goalSum_(x); return [r.v, r.cur]; }, day = x => c.goalDay_(x, TZ);
  eq([S(20000), S('20 000 $'), S('900 тис.'), S('1,2 млн грн'), S('20.000'), S('1 500,50 ₴'), S('$ 3k'), S('600 євро')], [[20000, ''], [20000, '$'], [900000, ''], [1200000, '₴'], [20000, ''], [1500.5, '₴'], [3000, '$'], [600, '€']]);
  eq([S(''), S('багато'), S(0), S(-5), S(null)], [[null, ''], [null, ''], [null, ''], [null, ''], [null, '']]);
  eq([day('2028-12-31'), day('31.12.2028'), day('12.2028'), day('грудень 2028'), day('до грудня 2028'), day('2028'), day(2028)], Array(6).fill('2028-12-31').concat(['2028-12-31']));
  eq([day('лютий 2028'), day('2.2028'), day('5.1.2027')], ['2028-02-29', '2028-02-29', '2027-01-05']);
  eq([day('31.02.2028'), day('13.2028'), day('скоро'), day(''), day('99')], ['', '', '', '', '']);
  eq([1, 2, 5, 11, 12, 21, 22, 112].map(c.monthsN_), ['1 місяць', '2 місяці', '5 місяців', '11 місяців', '12 місяців', '21 місяць', '22 місяці', '112 місяців']);
  eq([c.namesText_(['А']), c.namesText_(['А', 'Б']), c.namesText_(['А', 'Б', 'В']), c.namesText_(['А', 'Б', 'В', 'Г'])], ['«А»', '«А» і «Б»', '«А», «Б» і «В»', '«А», «Б», «В» і ще 1']);
});

t('курс: лише до гривні, один запит на день без токена й даних таблиці; Mono не відповів: лишається вчорашній, наступна спроба за годину', () => {
  const env = setup(), c = env.ctx;
  eq(c.fxParse_(FX), { '$': { buy: 44.1, sell: 44.6 }, '€': { buy: 50.2, sell: 51.1 } });
  eq([c.fxParse_(null), c.fxParse_([{ currencyCodeA: 840, currencyCodeB: 980, rateCross: 43 }])], [{}, { '$': { buy: 43, sell: 43 } }]);
  eq(c.fxSync_('2027-03-10').$, { buy: 44.1, sell: 44.6 }); c.fxSync_('2027-03-10'); c.fxSync_('2027-03-10');
  eq(env.fxCalls.length, 1); assert.ok(!env.fxCalls[0].headers && !env.fxCalls[0].payload, 'запит без токена й тіла');
  env.fx = null; kit.freeze(env, at('2027-03-11'));
  eq([c.fxSync_('2027-03-11').d, c.fxSync_('2027-03-11').$.sell, env.fxCalls.length], ['2027-03-10', 44.6, 2], 'вчорашній курс, без спроб на кожен запуск');
  kit.freeze(env, at('2027-03-11', '11:30')); env.fx = FX; eq([c.fxSync_('2027-03-11').d, env.fxCalls.length], ['2027-03-11', 3]);
});

/* ---------- рахунок ---------- */

t('рядки «Регулярних» для рахунку: дохід, платежі (щокварталу й щороку на місяць), заощадження, борги до останнього платежу; «мені винні», бюджети, вимкнене, закрите не беремо', () => {
  const env = setup({ reg: PAY.concat([['Страхівка', 'Підписки', 3600, 15, 'щороку'], ['Дрібне', 'Підписки', 930, 15, 'щокварталу'], ['Відпустка', 'Заплати собі', 2100, 8, 'щомісяця'], food(17000),
    debt('Телефон', 2300, 25, '2026-12-25', 'частинами', 13800), ['Позичив Іванові', 'Повернули борг', 4000, 20, 'щомісяця', '', '', '', 'так', '', 'позика: мені винні', 8000], ['Старе', 'Підписки', 330, 5, 'щомісяця', '', '', '', 'ні']]) });
  const c = env.ctx, r = c.regCalc_(env.ss, c.readJournal_(env.ss), '2027-03-10'), l = c.goalLines_(r.rules, r.w.state, c.catTypes_(env.ss), '2027-03-10');
  eq(l.map(x => [x.name, x.kind, x.per]), [['Зарплата тест', 'in', 31000], ['Аванс тест', 'in', 26000], ['Оренда тест', 'must', 14300], ['Комуналка тест', 'must', 3100], ['Страхівка', 'must', 300], ['Дрібне', 'must', 310], ['Відпустка', 'save', 2100], ['Телефон', 'debt', 2300]]);
  eq([l[7].next, l[7].last, l[7].lastDay, l[7].noEnd], ['2027-03', '2027-08', '2027-08-25', false]);
});

t('дата: місяць за місяцем; борг закрився, його гроші вільні; спершу закривається мінус на картці; дата з точністю до дня', () => {
  const c = makeEnv({}).ctx, L = (name, kind, per, o) => Object.assign({ name: name, kind: kind, per: per }, o);
  const f = o => Object.assign({ today: '2027-03-10', lines: [L('дохід', 'in', 50000), L('оренда', 'must', 15000), L('А', 'debt', 4000, { next: '2027-03', last: '2027-05', lastAmt: 1000 })], life: { per: 21000 }, tax: 0, start: 0 }, o);
  let r = c.goalRun_(f(), 60000);
  eq(r.months.slice(0, 4).map(m => [m.ym, m.free, m.ended]), [['2027-04', 10000, []], ['2027-05', 13000, []], ['2027-06', 14000, ['А']], ['2027-07', 14000, []]], 'останній платіж менший: лише залишок');
  eq([r.plus, r.date], ['2027-04', '2027-08-20'], '10 + 13 + 14 + 14 = 51 тис. до липня, решта 9 з 14 тис.: 20 серпня');
  r = c.goalRun_(f({ start: -12000 }), 60000); eq(r.date, '2027-09-15', 'мінус 12 тис. на картці закривається першим');
  r = c.goalRun_(f({ start: 5000 }), 60000); eq(r.date, '2027-08-20', 'залишок на картці ще не зібране: у мету не йде, доки ви його не відклали');
  eq(c.goalRun_(f(), 0).date, '2027-03-10', 'уже зібрано'); eq([c.goalRun_(f(), null).date, c.goalRun_(f(), null).plus], ['', '2027-04'], 'мети немає: лише плюс');
  // мінус, з якого виводить закритий борг; і мінус назавжди
  r = c.goalRun_(f({ life: { per: 33000 } }), 10000); eq([r.months.slice(0, 3).map(m => m.free), r.plus, r.date, r.need], [[-2000, 1000, 2000], '2027-05', '2027-11-15', 0], 'квітень −2, травень +1, далі по 2 тис.: у жовтні 9, решта 1 з 2: 15 листопада');
  r = c.goalRun_(f({ life: { per: 40000 } }), 10000); eq([r.plus, r.date, r.need], ['', '', 5000], 'після всіх боргів бракує 5 тис. щомісяця');
  // борг без кінця не закінчується ніколи
  const open = f({ life: { per: 33000 } }); open.lines[2] = L('А', 'debt', 4000, { next: '2027-03', last: '', noEnd: true });
  r = c.goalRun_(open, 10000); eq([r.plus, r.need], ['', 2000]);
  // дохід і платіж з датами «З» і «До»
  const dated = f(); dated.lines.push(L('друга робота', 'in', 9000, { from: '2027-06' }), L('курс', 'must', 3000, { to: '2027-04' }));
  eq(c.goalRun_(dated, null).months.slice(0, 3).map(m => [m.free, m.ended]), [[7000, []], [13000, ['курс']], [23000, ['А']]]);
});

t('«що буде, якщо»: той самий рахунок з однією зміною: купити зараз, новий платіж, закрити борг, ще дохід; скільки буде до дати', () => {
  const c = makeEnv({}).ctx, f = { today: '2027-03-10', lines: [{ name: 'дохід', kind: 'in', per: 50000 }, { name: 'А', kind: 'debt', per: 4000, next: '2027-03', last: '2028-02', lastAmt: 4000 }], life: { per: 36000 }, tax: 0, start: 0 }, d = w => c.goalRun_(f, 60000, w).date;
  eq(d(), '2027-09-30');
  eq([d({ once: -5000 }), d({ add: [{ name: 'б', per: 2000, n: 3 }] }), d({ add: [{ name: 'б', per: 2000, n: 0 }] }), d({ drop: ['А'] }), d({ income: 5000 }), d({ life: -2000 })],
    ['2027-10-16', '2027-10-19', '2027-11-15', '2027-08-09', '2027-07-31', '2027-08-31']);
  eq(c.goalShift_({ date: d() }, { date: d({ drop: ['А'] }) }), { days: -52, of: 'date' });
  eq(c.goalRun_(f, 60000, { by: '2027-08-31' }).by, { sum: 50000, n: 5 });
  eq([c.goalShift_(null, {}), c.goalShift_({ plus: '2027-05' }, { plus: '2027-08' }), c.goalShift_({ plus: '' }, { plus: '2027-08' }), c.goalShift_({ date: '', plus: '' }, { date: '', plus: '' })], [null, { days: 90, of: 'plus' }, { days: -9999, of: 'plus' }, null]);
});

t('життя: факт повних місяців понад рядки «Регулярних» (оренда двічі не рахується, навіть якщо планів тоді ще не було), чернетки теж; бюджет більший за факт: бюджет; нова таблиця: темп', () => {
  const rows = [['2027-01-03', 14300, 'Оренда житла', '', FACT], ['2027-01-10', 9000, 'Продукти', '', FACT], ['2027-01-12', 2900, 'Комуналка', '', FACT], ['2027-02-03', 14300, 'Оренда житла', '', FACT], ['2027-02-10', 11000, 'Продукти', '', FACT],
    ['2027-02-13', 3400, 'Комуналка', '', FACT], ['2027-02-20', '', '', 'Магазин', DRAFT, -1500], ['2027-02-21', 5000, 'Заплати собі', '', FACT], ['2027-02-22', 26000, 'Зарплата', '', FACT], ['2027-03-05', 7000, 'Продукти', '', FACT], ['2026-12-05', 99000, 'Техніка', 'до старту обліку', FACT]];
  const env = setup({ reg: PAY, rows: rows, start: '2027-01-01' }), c = env.ctx, f = c.goalFacts_(env.ss, {});
  eq(f.life, { per: 10750, bud: 0, fact: 10750, n: 2 }, 'січень 9 000 (комуналка й оренда стоять рядками), лютий 11 000 і чернетка 1 500: у середньому 10 750');
  rules(env, PAY.concat([food(17000)])); eq(c.goalFacts_(env.ss, {}).life, { per: 17000, bud: 17000, fact: 10750, n: 2 });
  const young = setup({ reg: PAY, main: { 'Витрачаєте ≈ на день': 430 } }); eq(young.ctx.goalFacts_(young.ss, {}).life, { per: 12900, bud: 0, fact: 12900, n: 0 }, 'повного місяця ще немає');
});

t('податки ФОП: 2 група фіксовано, 3 група від доходу останніх трьох місяців, ЄСВ; податок уже рядком «Регулярних» удруге не рахується', () => {
  const env = setup({ reg: PAY }), c = env.ctx, f = env.ss.getSheetByName('ФОП'), r = c.fopRates_(env.ss, 2027);
  eq(c.goalFacts_(env.ss, {}).tax, 0);
  c.modSet_(env.ss, 'fop', true); f.getRange('A14:E14').setValues([['Олена', '2', '', 'так', 'так']]);
  const all = Math.round((r.ep2 + r.vz12 + r.esv) * 100) / 100; eq(c.goalFacts_(env.ss, {}).tax, all);
  rules(env, PAY.concat([['Податки руками', 'Єдиний податок', 1000.5, 15, 'щомісяця']])); eq(c.goalFacts_(env.ss, {}).tax, Math.round((all - 1000.5) * 100) / 100);
  rules(env, PAY); f.getRange('A14:E14').setValues([['Олена', '3', '', 'ні', 'ні']]);
  journal(env, [['2027-01-10', 60000, 'Дохід ФОП', '', FACT], ['2026-12-10', 30000, 'Дохід ФОП', '', FACT]]); eq(c.goalFacts_(env.ss, {}).tax, 30000 * r.ep3 / 100);
});

/* ---------- аркуш ---------- */

t('аркуш у шаблоні: перший, дві колонки, решта цілей схована, «Щоденник» схований; мети немає: каже, що вписати; порожня таблиця нічого не лякає', () => {
  const env = setup(), sh = G(env);
  eq(env.ss.getSheets()[0].getName(), GOAL); assert.ok(!sh.isSheetHidden() && env.ss.getSheetByName(LOG).isSheetHidden());
  eq([1, 2, 3, 5].map(k => sh.isColumnHiddenByUser(k)), [false, false, true, true]); eq(sh.getRange(GL(env).name, 1, 7, 1).getValues().map(x => x[0]), ['Що', 'Скільки', 'Валюта', 'До коли', 'Навіщо', 'Банка', 'Уже є']);
  env.ctx.goalSync_(env.ss);
  eq(top(env), ['🎯 Куди ви йдете?', 'Впишіть нижче: що, скільки, до коли', '', 'І таблиця порахує день, коли ви там будете.', '', '']);
  eq([calc(env).filter(x => x[0]).length, road(env), log(env), env.ctx.goalState_(env.ss), env.fxCalls.length], [0, [], [], null, 0], 'без мети ні щоденника, ні запитів курсу');
});

t('правка мети: «20 000 $» і «грудень 2028» стають числом, валютою й датою, дата рахується одразу; дохід, платежі й життя видно рядками', () => {
  const env = goal(setup({ reg: PAY.concat(DEBTS, [food(22200)]) }), { name: 'Перший внесок', sum: '20 000 $', by: 'грудень 2028' }), sh = G(env);
  eq([cell(env, 'sum').getValue(), cell(env, 'cur').getValue(), env.Utilities.formatDate(cell(env, 'by').getValue(), TZ, 'yyyy-MM-dd')], [20000, '$', '2028-12-31']);
  const x = top(env);
  eq(x[0], '🎯 Перший внесок'); eq(x[1], 'Лютий 2032', '892 тис.: до березня 2028 назбирається 89 910, далі по 17 400 на місяць'); eq(x[2], '▱▱▱▱▱▱▱▱▱▱ 0 % · є 0 $ з 20 000 $');
  eq(x[3], 'Хотіли до грудня 2028: для цього треба ще 30 800 ₴ на місяць.'); eq(x[4], 'Найближче: 25.08 закриється «Телефон», 2 300 ₴ на місяць вільні.');
  eq(calc(env), [['Дохід', 57000], ['Платежі', -17400], ['Борги й частини', -11590], ['Податки ФОП', 0], ['Життя (бюджети)', -22200], ['Лишається', 5810], ['', '']]);
  eq(road(env), ['квітень 2027: 5 810 ₴', 'вересень 2027: 8 110 ₴ · закрито «Телефон»', 'березень 2028: 12 200 ₴ · закрито «Ноутбук»', 'квітень 2028: 17 400 ₴ · закрито «Позика тест»']);
  eq(cap(env), '🎯 Перший внесок: лютий 2032\nНайближче: 25.08 закриється «Телефон», 2 300 ₴ на місяць вільні'); eq(env.fxCalls.length, 1);
  assert.ok(env.docProps.getProperty('goal_state').length < 4500, 'стан уміщається у властивість: ' + env.docProps.getProperty('goal_state').length);
});

t('хочете в темпі: «на N місяців раніше»; далі, ніж за 10 років: дати не називаємо, кажемо, скільки бракує; зібрано: свято', () => {
  const env = goal(setup({ reg: PAY.concat(DEBTS, [food(22200)]) }), { name: 'Море', sum: 90000, by: '2028-08-31' });
  eq([top(env)[1], top(env)[3], cap(env).split('\n')[0]], ['Квітень 2028', 'У темпі: на 4 місяці раніше, ніж хотіли.', '🎯 Море: квітень 2028, у темпі']);
  goal(env, { by: '2027-02-28' }); eq([top(env)[1], top(env)[3], cap(env).split('\n')[0]], ['Квітень 2028', 'Хотіли до лютого 2027: не встигаємо. Поставте нову дату в «До коли».', '🎯 Море: квітень 2028'], 'бажаний день уже минув');
  goal(env, { name: 'Квартира', sum: '3 млн', by: '' }); eq([top(env)[1], top(env)[3]], ['Понад десять років', 'Щоб дійти за п\'ять років, треба ще 34 600 ₴ на місяць.']);
  goal(env, { name: 'Море', sum: 90000, have: 90000 }); eq([top(env)[1], top(env)[2], top(env)[4], cap(env)], ['Зібрано! 🎉', '▰▰▰▰▰▰▰▰▰▰ 100 % · є 90 000 ₴ з 90 000 ₴', '', '🎯 Море: зібрано! 🎉']);
  goal(env, { have: 27000 }); eq([top(env)[2], state(env).have], ['▰▰▰▱▱▱▱▱▱▱ 30 % · є 27 000 ₴ з 90 000 ₴', 27000]);
});

t('поки мінус: місяць, з якого буде плюс, і який платіж його дасть; борг без «Лишилось»: «не пізніше», і аркуш просить саме ці рядки, а не вигадує', () => {
  const regs = PAY.concat(DEBTS, [food(31900)]), env = goal(setup({ reg: regs, main: { 'Як зараз: на картці на кінець місяця': -8200 } }), { name: 'Море', sum: 90000 });
  eq(top(env).slice(1, 5), ['Плюс з березня 2028', '▱▱▱▱▱▱▱▱▱▱ 0 % · є 0 ₴ з 90 000 ₴', 'Далі мета: серпень 2029, якщо нічого не міняти. Кожен закритий платіж її наближає.', 'Найближче: 25.08 закриється «Телефон», 2 300 ₴ на місяць вільні.']);
  eq(road(env)[2], 'березень 2028: 2 500 ₴ · плюс · закрито «Ноутбук»'); eq(calc(env)[6], ['Спершу закрити мінус на картці', -8200]);
  const open = regs.map(x => (x[0] === 'Ноутбук' ? x.slice(0, 11).concat(['', 190]) : x)); rules(env, open); env.ctx.goalSync_(env.ss);
  eq([top(env)[1], top(env)[5]], ['Плюс не пізніше, ніж з квітня 2028', 'Щоб дата була точною, відповідайте нижче, скільки лишилось сплатити: «Ноутбук».']);
  rules(env, PAY.concat(DEBTS.map(x => x.slice(0, 11)), [food(31900)])); env.ctx.goalSync_(env.ss);
  eq([top(env)[1], cap(env)], ['Спершу впишіть, скільки лишилось', '🎯 Море: спершу впишіть, скільки лишилось\nВідповідайте на «Моя мета»: «Телефон», «Ноутбук» і ще 1']);
  rules(env, PAY.concat([food(40900)])); env.ctx.goalSync_(env.ss); eq(top(env).slice(1, 4), ['До плюсу бракує 1 300 ₴ на місяць', '▱▱▱▱▱▱▱▱▱▱ 0 % · є 0 ₴ з 90 000 ₴', 'Стільки треба вивільнити або заробити, щоб мета рушила.']);
  rules(env, PAY.slice(2)); env.ctx.goalSync_(env.ss); eq(top(env)[1], 'Не бачу вашого доходу');
  // курсу ще немає: чекаємо, не вигадуємо
  const no = goal(setup({ reg: PAY, fx: null }), { name: 'Море', sum: 900, cur: '$' }); eq([top(no)[1], state(no).kind], ['Чекаю курс валюти', 'rate']);
});

t('записує лише змінене: другий рахунок того ж дня клітинок не чіпає; рядок щоденника один на день', () => {
  const env = goal(setup({ reg: PAY.concat(DEBTS, [food(22200)]) }), { name: 'Море', sum: 90000 }), C = kit.instrument(env);
  const m = kit.measure(C, () => env.ctx.goalSync_(env.ss)); eq(m.writeCells, 0); eq(log(env).length, 1);
  eq(log(env)[0].slice(0, 7), ['2027-03-10', 'Море', '2028-04-01', 'квітень 2027', '0', '5810', '']);
});

t('банка: «Уже є» бере з «Накопичень», у доларовій банці рівно стільки доларів; гривнева банка на доларову мету: за курсом продажу; банку закрили: лишається останнє', () => {
  const env = setup({ reg: PAY.concat([food(22200)]) }), c = env.ctx, reg = env.ss.getSheetByName('Регулярні');
  const jar = (title, balance, code, g) => ({ id: title, title: title, balance: balance, goal: g || 0, currencyCode: code });
  c.savingsSync_(env.ss, [jar('На море', 1270000, 980, 9000000), jar('Долари', 151000, 840, 2000000), jar('Старі фунти', 5000, 826)], []);
  eq(reg.getRange('W17:Z19').getValues().map(r => r.slice(0, 1).concat(r.slice(2))), [['На море', 12700, 90000], ['Долари', 66591, 882000], ['', '', '']], 'у гривні за курсом купівлі; валюта без курсу не вигадується');
  eq([JSON.parse(env.docProps.getProperty('sav_fx')), env.docProps.getProperty('goal_due')], [{ 'долари': { cur: '$', v: 1510 } }, '1']);
  // інший учасник сім'ї імпортує свої банки: доларова банка першого лишається
  const mine = env.userProps.getProperty('mono_jars_mine'); env.userProps.deleteProperty('mono_jars_mine'); c.savingsSync_(env.ss, [jar('Інша', 90000, 980)], []); eq(JSON.parse(env.docProps.getProperty('sav_fx')), { 'долари': { cur: '$', v: 1510 } }); env.userProps.setProperty('mono_jars_mine', mine);
  goal(env, { name: 'Внесок', sum: '20 000 $', jar: 'Долари' }); eq([cell(env, 'have').getValue(), state(env).have], [1510, 1510]);
  goal(env, { jar: 'На море' }); eq(state(env).have, Math.round(12700 / 44.6 * 100) / 100);
  goal(env, { cur: '₴', sum: 90000 }); eq(cell(env, 'have').getValue(), 12700);
  goal(env, { jar: 'Немає такої' }); eq(state(env).have, 12700, 'останнє відоме');
  // залишок банки змінився імпортом: дату порахує найближчий запуск
  goal(env, { jar: 'На море' }); eq(env.docProps.getProperty('goal_due'), null); c.savingsSync_(env.ss, [jar('На море', 1270000, 980, 9000000), jar('Долари', 151000, 840, 2000000)], []); eq(env.docProps.getProperty('goal_due'), null, 'нічого не змінилось');
  c.savingsSync_(env.ss, [jar('На море', 1390000, 980, 9000000), jar('Долари', 151000, 840, 2000000)], []); eq(env.docProps.getProperty('goal_due'), '1');
  c.goalIfDue_(env.ss); eq([state(env).have, env.docProps.getProperty('goal_due'), c.goalIfDue_(env.ss)], [13900, null, null]);
});

/* ---------- щоденник ---------- */

t('щоденник і зсув: наступного дня видно, на скільки ближче й чому; «Рішення» скрипт не чіпає; дрібний зсув мовчить; щопонеділка замість перемоги ваше «навіщо»', () => {
  const env = goal(setup({ reg: PAY.concat(DEBTS, [food(22200)]), at: '2027-03-10' }), { name: 'Море', sum: 90000, why: 'щоб діти побачили море' }), c = env.ctx;
  env.ss.getSheetByName(LOG).getRange('H2').setValue('кошик у суботу');
  kit.freeze(env, at('2027-03-11')); c.goalSync_(env.ss); eq([log(env).length, state(env).shift, cap(env).split('\n')[1]], [2, { days: 0, of: 'date' }, 'Найближче: 25.08 закриється «Телефон», 2 300 ₴ на місяць вільні']);
  kit.freeze(env, at('2027-03-12')); rules(env, PAY.concat(DEBTS.slice(1), [food(22200)])); c.goalSync_(env.ss);
  eq([state(env).date, state(env).shift.days], ['2028-03-03', -29]); eq(cap(env).split('\n')[1], '🟢 Ближче на 29 днів: закрито «Телефон», 2 300 ₴ на місяць вільні');
  rules(env, PAY.concat(DEBTS.slice(1), [food(22200), ['Зал', 'Підписки', 1700, 5, 'щомісяця']])); c.goalSync_(env.ss);
  eq(state(env).why_, ['закрито «Телефон», 2 300 ₴ на місяць вільні', 'новий платіж «Зал», 1 700 ₴ на місяць'], 'того самого дня порівнюємо з учора, а не з ранком');
  kit.freeze(env, at('2027-03-13')); rules(env, PAY.concat(DEBTS.slice(1), [food(28400)])); c.goalSync_(env.ss); assert.ok(/^↔ Далі на \d+ (дн|міс)[а-яії]+: життя 22 200 ₴ → 28 400 ₴ на місяць$|^↔ Далі на .*: більше немає «Зал»/.test(cap(env).split('\n')[1]), cap(env));
  eq(log(env).map(r => [r[0], r[7]]), [['2027-03-10', 'кошик у суботу'], ['2027-03-11', ''], ['2027-03-12', ''], ['2027-03-13', '']]);
  kit.freeze(env, at('2027-03-14')); c.goalSync_(env.ss); kit.freeze(env, at('2027-03-15')); c.goalSync_(env.ss); eq(cap(env).split('\n')[1], '«щоб діти побачили море»', 'понеділок');
  eq(c.goalLogMonths_(env.ss, 'Море'), [{ ym: '2027-03', have: 0 }]); eq(c.goalLogMonths_(env.ss, 'Інша'), []);
});

/* ---------- Telegram ---------- */

function withBot(env) { env.userProps.setProperties({ tg_token: BOT, tg_chat: '77' }); const c = env.ctx, d = c.todayKey_(env.ss); env.docProps.setProperties({ rep_week: c.weekOf_(d).key, rep_month: c.prevYm_(d.slice(0, 7)) }); return env; }
const spec = env => { const c = env.ctx, r = c.tgpPng_(c.tgpCtx_(env.ss, {}), 'goal'); return r.blob ? Object.assign({ cap: sp(r.cap), icon: r.icon }, r.blob.chart.spec) : r; };

t('картинка: є дата: шлях до мети (зібране з щоденника, далі за планом, межа); мінус: скільки лишається щомісяця до плюсу; зібрано: повна смужка; мети немає: без картинки', () => {
  const env = goal(setup({ reg: PAY.concat(DEBTS, [food(22200)]) }), { name: 'Море', sum: 90000, have: 12400 }), c = env.ctx;
  env.ss.getSheetByName(LOG).getRange('A3:E4').setValues([[D(env, '2027-01-31'), 'Море', '', '', 8300], [D(env, '2027-02-28'), 'Море', '', '', 10400]]);
  let s = spec(env);
  eq([s.type, s.icon, s.opts.title, s.table.cols.map(x => x[1])], ['LINE', '🎯', 'Море: лютий 2028', ['', 'Зібрано', 'За планом', 'Мета, ₴', 'Зараз']]);
  eq([s.table.rows.slice(0, 4), s.table.rows[s.table.rows.length - 1]], [[['січ 27', 8300, null, 90000, null], ['лют 27', 10400, null, 90000, null], ['бер 27', 12400, 12400, 90000, 12400], ['кві 27', null, 18210, 90000, null]], ['лют 28', null, 90000, 90000, null]]);
  rules(env, PAY.concat(DEBTS, [food(31900)])); c.goalSync_(env.ss); s = spec(env);
  eq([s.type, s.opts.title, s.table.cols.map(x => x[1]), s.table.rows[0], s.table.rows[11], s.table.rows.length], ['COLUMN', 'Море: плюс з березня 2028', ['', 'Бракує на місяць', 'Лишається на місяць'], ['кві 27', -3890, null], ['бер 28', null, 2500], 15]);
  eq(s.opts.colors, [K(c, 'DKC.orange'), K(c, 'DKC.green')]);
  goal(env, { have: 90000 }); s = spec(env); eq([s.type, s.opts.title], ['LINE', 'Море: зібрано!']);
  const fresh = goal(setup({ reg: PAY }), { name: 'Море', sum: 9000, have: 9000 }); s = spec(fresh); eq([s.type, s.table.rows], ['BAR', [['Море', 9000]]]);
  const none = setup({ reg: PAY }); assert.ok(/ще не вписано/.test(spec(none).why)); eq(none.ctx.tgpKeys_('morning', none.ctx.tgpCtx_(none.ss, {}))[0], 'fc');
  eq(env.ctx.tgpKeys_('morning', env.ctx.tgpCtx_(env.ss, {})).slice(0, 2), ['goal', 'fc'], 'режим «Усе»: мета першою');
});

t('вранці одне тихе фото: мета; без мети й з вимкненим модулем «Гроші до зарплати»; щомісяця той самий мінус: «Гроші до зарплати» з рядком мети', () => {
  const rows = [['2027-03-05', 31000, 'Зарплата', '', FACT], ['2027-03-06', 9400, 'Техніка', '', FACT]], M = { 'Період «моїх»: ключ': '2027-03-05', 'Доступно моїх сьогодні': 21600, 'Можна на день': 1800 };
  const fill = env => { const j = env.ss.getSheetByName('Журнал'); [[5, 31000, 0], [6, 0, 9400]].forEach(x => { j.put(x[0], 19, x[1], ''); j.put(x[0], 20, x[2], ''); j.put(x[0], 36, D(env, '2027-03-05'), ''); }); return withBot(env); };
  const env = fill(goal(setup({ reg: PAY.concat(DEBTS, [food(22200)]), rows: rows, main: M }), { name: 'Море', sum: 90000 })), c = env.ctx;
  main(env, { 'Період «моїх»: ключ': D(env, '2027-03-05'), 'Сьогодні': D(env, '2027-03-10') });
  c.mbsMorning(); eq(env.tg.map(x => [x.m, x.loud, x.titles]), [['sendPhoto', false, ['Море: квітень 2028']]]); eq(env.tg[0].cap, '🎯 Море: квітень 2028\nНайближче: 25.08 закриється «Телефон», 2 300 ₴ на місяць вільні');
  c.modSet_(env.ss, 'goal', false); env.docProps.deleteProperty('tg_sent_day'); env.tg.length = 0; c.mbsMorning(); assert.ok(/^Гроші до /.test(env.tg[0].titles[0]), env.tg[0].titles[0]); assert.ok(env.ss.getSheets()[0].isSheetHidden() || c.cnModule('goal', false));
  c.modSet_(env.ss, 'goal', true); rules(env, PAY.concat([food(40900)])); c.goalSync_(env.ss); env.docProps.deleteProperty('tg_sent_day'); env.tg.length = 0; c.mbsMorning();
  assert.ok(/^Гроші до /.test(env.tg[0].titles[0]) && /^🎯 Море: до плюсу бракує 1 300 ₴ на місяць\nМої 21 600 ₴/.test(env.tg[0].cap), JSON.stringify(env.tg[0]));
});

/* ---------- панель, модуль, крок, перенесення ---------- */

t('панель «Куди ви йдете?»: мета, сума словами, дата; одразу каже, коли; помилки людською мовою; модуль вимкнено: блоку немає', () => {
  const env = setup({ reg: PAY.concat([food(22200)]) }), c = env.ctx;
  eq(c.cnState().goal, { name: '', sum: null, cur: '₴', by: '', why: '', curs: ['₴', '$', '€'], when: '', pace: '' });
  assert.throws(() => c.cnGoal('', '900', '₴', '', ''), /куди ви йдете/); assert.throws(() => c.cnGoal('Море', 'багато', '₴', '', ''), /Скільки/); assert.throws(() => c.cnGoal('Море', '900', '₴', 'скоро', ''), /дату/);
  const g = c.cnGoal('Море', '90 тис.', '₴', '2027-12-31', 'щоб відпочити').goal;
  eq([g.name, g.sum, g.cur, g.by, g.why, g.when, sp(g.pace)], ['Море', 90000, '₴', '2027-12-31', 'щоб відпочити', 'Вересень 2027', 'У темпі: на 3 місяці раніше, ніж хотіли.']);
  c.startWizard(); const h = env.calls.sidebars.pop().html; ['Куди ви йдете?', "run('cnGoal'", 'id="gs"'].forEach(x => assert.ok(h.indexOf(x) >= 0, x));
  c.cnModule('goal', false); eq([c.cnState().goal, G(env).isSheetHidden()], [null, true]); eq(cell(env, 'name').getValue(), 'Море', 'вписане лишається');
  c.cnModule('goal', true); eq([G(env).isSheetHidden(), env.docProps.getProperty('goal_due')], [false, '1']);
});

t('правка в таблиці йде через той самий mbsEdit; чужі клітинки аркуша нічого не запускають; захист: вільні лише ваші клітинки', () => {
  const env = setup({ reg: PAY.concat([food(22200)]) }), c = env.ctx, sh = G(env);
  cell(env, 'name').setValue('Море'); cell(env, 'sum').setValue('90 000'); c.mbsEdit({ range: cell(env, 'sum'), source: env.ss, value: '90 000' }); eq([cell(env, 'sum').getValue(), cell(env, 'cur').getValue(), top(env)[1]], [90000, '₴', 'Вересень 2027']);
  eq([c.goalEdit_({ range: sh.getRange(GL(env).calc, 2) }), c.goalEdit_({ range: sh.getRange(GL(env).name, 1) })], [false, false]);
  const p = c.protectList_(env.ss).filter(x => x.sheet === GOAL || x.sheet === LOG).map(x => [x.sheet, x.allow]); eq(p, [[GOAL, ['B29:B35', 'A52', 'B8', 'B9:B16', 'A18', 'A21', 'A23', 'A25', 'B37:B40', 'B42:B45', 'B47:B50', 'A62', 'B55:B59']], [LOG, []]]);
});

t('план змінився: синхронізація планів перераховує дату сама; щодня теж', () => {
  const env = kit.live(goal(setup({ reg: PAY.concat([food(22200)]) }), { name: 'Море', sum: 90000 })), c = env.ctx;
  eq(state(env).date, '2027-09-06', '17 400 на місяць'); rules(env, PAY.concat([food(17000)])); c.regPlansSync_(env.ss); eq(state(env).date, '2027-07-31', '22 600 на місяць');
  kit.freeze(env, at('2027-03-11')); eq(c.goalState_(env.ss).d, '2027-03-11', 'стан учорашній: перераховано перед картинкою');
});

t('крок 59 на таблиці з 0.6.0: вкладка перша, рядок модуля в кінці, «Щоденник» схований, ваші аркуші, порядок і вибір модулів на місці; копія перед змінами; вдруге нічого', () => {
  const env = setup({ reg: PAY.concat(DEBTS.map(x => x.slice(0, 11)), [food(22200)]) }), c = env.ctx, st = env.ss.getSheetByName('Налаштування');
  env.ss.deleteSheet(G(env)); env.ss.deleteSheet(env.ss.getSheetByName(LOG)); st.getRange('A53:C53').clearContent(); st.getRange('B51').setValue('так'); env.ss.insertSheet('Мій аркуш'); K(c, 'MODS_CACHE_ = null');
  env.docProps.setProperties({ schema_v: '58', prot: 'on' }); const files = env.files.length, before = env.ss.getSheets().map(s => s.getName());
  const r = c.schemaRun_(env.ss), step = r.rep.steps.filter(x => x.lines[0] !== 'уже було');
  eq([r.rep.err, step.map(x => x.v), env.files.length], ['', [59], files + 1]); assert.ok(step[0].lines.some(x => /бракує цифри в рядках: «Телефон», «Ноутбук» і «Позика тест»/.test(x)), step[0].lines.join('\n'));
  eq(env.ss.getSheets().map(s => s.getName()).filter(x => x !== LOG), [GOAL].concat(before)); assert.ok(env.ss.getSheetByName(LOG).isSheetHidden());
  eq([st.getRange('A53:B53').getValues()[0], st.getRange('B51').getValue(), c.modOn_('goal')], [['🎯 Моя мета', 'так'], 'так', true]); assert.ok(G(env).prots.length > 0, 'захист накрив і нову вкладку');
  assert.strictEqual(c.schemaRun_(env.ss).ran, false);
  // режими «Картинка» і «Тиша» звіту про оновлення не надсилають: що зробив крок, видно в «🩺 Стані таблиці», і «Оновити зараз» його не стирає
  c.schemaUpdateNow(); c.tableStatus(); const box = env.calls.dialogs.pop().html; assert.ok(/Останнє оновлення \d\d\.\d\d \d\d:\d\d: 58 → /.test(box) && box.indexOf(': 58 → ' + c.schemaLast_() + '<') > 0 && /бракує цифри в рядках: «Телефон»/.test(box), box.slice(0, 1500));
  const fresh = setup({ reg: PAY }); fresh.ctx.tableStatus(); assert.ok(!/Останнє оновлення/.test(fresh.calls.dialogs.pop().html), 'нова таблиця: оновлень ще не було');
  const long = c.schemaRep_({ t: 0, from: 1, to: 9, steps: [1, 2, 3, 4, 5].map(v => ({ v: v, lines: Array.from({ length: 9 }, () => 'є'.repeat(400)) })).concat([{ v: 6, lines: ['уже було'] }]) }); assert.ok(Buffer.byteLength(long) < 9000 && JSON.parse(long).steps.map(x => x.v).join() === '1,2,3,4,5', String(Buffer.byteLength(long)));
});

t('«📦 Перенести дані»: мета, щоденник, «Накопичення» (депозит, вписаний руками) і «Налаштування» B37, B38 переїздять у нову копію', () => {
  const old = goal(setup({ reg: PAY.concat([food(22200)]) }), { name: 'Море', sum: 90000, by: '2028-08-31', have: 4300 }), env = setup(), c = env.ctx, os = old.ss.getSheetByName('Налаштування');
  old.ss.getSheetByName('Регулярні').getRange('W17:Z17').setValues([['Депозит тест', 'своє', 41000, 60000]]); os.getRange('B37').setValue('ні'); os.getRange('B38').setValue(6400);
  const r = c.migrateCore_(old.ss, env.ss); assert.ok(r.lines.some(l => /«🎯 Моя мета»: цілей 1/.test(l)) && r.lines.some(l => /«Щоденник мети»: рядків 1/.test(l)), r.lines.join('\n'));
  eq(['name', 'sum', 'cur', 'have'].map(k => cell(env, k).getValue()), ['Море', 90000, '₴', 4300]); assert.ok(cell(env, 'cur').getDataValidation(), 'список валют на місці');
  eq(env.ss.getSheetByName('Регулярні').getRange('W17:Z17').getValues()[0], ['Депозит тест', 'своє', 41000, 60000]); eq(env.ss.getSheetByName('Налаштування').getRange('B37:B38').getValues().map(x => x[0]), ['ні', 6400]);
  eq([log(env).length, env.docProps.getProperty('goal_due')], [1, '1']);
});

t('код повернули на старішу версію, а вкладка ще від новішої: доки кроки не звірили будову, у неї нічого не пишемо; перший запуск ставить свою, вписана мета лишається', () => {
  const env = setup({ reg: PAY }), c = env.ctx, L = GL(env), N = K(c, 'GOAL_LABELS'), keys = K(c, 'GOAL_INPUTS'), V = { name: 'Море', sum: 90000, cur: '₴', why: 'щоб відпочити', have: 4300 }, dp = env.docProps, g = G(env);
  c.ensureSize_(g, 140, 8); const all = g.getRange(1, 1, 140, 8); all.breakApart(); all.clearDataValidations(); all.clearContent(); g.getRange(8, 1, 1, 2).setValues([['⚙️ Блок новішої версії', 'так']]);
  g.getRange(8, 2, 12, 1).setDataValidation(env.ctx.SpreadsheetApp.newDataValidation().requireValueInList(['так', 'ні']).setAllowInvalid(false).build());
  keys.forEach((k, i) => g.getRange(90 + i, 1, 1, 2).setValues([[N[k], V[k] === undefined ? '' : V[k]]]));
  dp.setProperties({ schema_v: '99', mbs_version: '9.9.9' }); const look = () => JSON.stringify(g.getRange(1, 1, 140, 2).getValues()), was = look();
  eq([c.goalSync_(env.ss), c.goalEdit_({ range: g.getRange(L.sum, 2), source: env.ss }), look() === was], [null, false, true], 'чужої будови не чіпаємо');
  c.mbsTick(); eq(keys.map(k => String(g.getRange(L[k], 2).getValue())), keys.map(k => String(V[k] === undefined ? '' : V[k]))); eq([c.goalLaid_(g), look().indexOf('Блок новішої') < 0, dp.getProperty('schema_fail'), dp.getProperty('mbs_version'), dp.getProperty('schema_v')], [true, true, null, K(c, 'TEMPLATE_VERSION'), '99']);
  eq(c.schemaTick_(env.ss), false, 'удруге нічого'); assert.ok(JSON.parse(dp.getProperty('goal_state')).sum === 90000, 'дату знову рахуємо');
});

console.log(n + ' tests passed');
