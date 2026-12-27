// Плани «Регулярних» і перекази з банку (версія 0.5.15, крок 38): у періоді від зарплати, відомий отримувач («Назва в банку»),
// частинами, один переказ на два плани, між своїми картками, зарплата за категорією, підказка «схоже, вже сплачено», звіт після імпорту,
// «Погашення наступного платежу X» → магазин X. Дані вигадані.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const K = (c, s) => vm.runInContext(s, c);
const TOKEN = 'uTestToken' + 'z'.repeat(30);

function setup(items) {
  const state = { items: items || [], accounts: [{ id: 'acc1', currencyCode: 980, type: 'black', creditLimit: 0, balance: 4000000, iban: 'UA00TEST', maskedPan: ['000000******4321'] }] };
  const env = makeEnv({ mono: url => {
    if (/client-info$/.test(url)) return { code: 200, body: { name: 'Тест', accounts: state.accounts } };
    if (/\/personal\/statement\//.test(url)) return { code: 200, body: state.items };
    return { code: 404, body: 'no' };
  }, promptText: TOKEN });
  env.ss.insertSheet('Аркуш1');
  env.ctx.setupTemplate();
  env.state = state;
  return env;
}
const day = (env, d) => env.Utilities.formatDate(new Date(Date.now() + (d || 0) * 86400000), 'Europe/Kiev', 'yyyy-MM-dd');
const sec = (env, key, hhmm) => Math.floor(env.Utilities.parseDate(key + ' ' + (hhmm || '12:00') + ':00', 'Europe/Kiev', 'yyyy-MM-dd HH:mm:ss').getTime() / 1000);
const REG = '🔁 план регулярний', DRAFT = '🏦 чернетка', FACT = '✅ факт';
const row = o => Object.assign({ row: 100, key: '2026-12-16', b: 0, c: '', d: '', e: '', g: '', i: '', bank: ['', '', '', '', '', ''], acct: '', blank: false, ajKey: '' }, o);
const rent = o => row(Object.assign({ row: 60, key: '2026-12-25', b: 10000, c: 'Оренда житла', d: '[Регулярний] Оренда: 12.2026', e: REG, ajKey: '2026-12-15' }, o));
function pure(env, k) {
  const c = env.ctx, types = c.catTypes_(env.ss), rules = c.readRules_(env.ss);
  return (items, journal, extra) => c.planImport_(Object.assign({ items: items, journal: journal, logged: new Set(), rules: rules, dateOf: it => it.key || k,
    timeOf: () => '', acc: { name: 'Mono Чорна *4321', kind: 'основна картка', who: '' }, types: types, autoFact: true }, extra || {}));
}
const op = (id, amount, o) => Object.assign({ id: id, time: 1, amount: amount * 100, description: 'Переказ на картку', mcc: 4829 }, o || {});

t('А: раніше за дату плану (у місяці плану): та сама сума виконує план (він лишається «☑ план виконано», факт окремим рядком), інша (−4 %) лише підказка', () => {
  const env = setup(), c = env.ctx, run = pure(env, '2026-12-16');
  let p = run([op('a1', -10000)], [rent()]);
  assert.strictEqual(p.takes.length, 0); assert.strictEqual(JSON.stringify(p.closes), JSON.stringify([{ row: 60, d: '[Регулярний] Оренда: 12.2026 · ✓ факт 16.12.2026 · 10 000 ₴' }]));
  assert.strictEqual(p.drafts.length, 1); assert.strictEqual(p.drafts[0].c, 'Оренда житла'); assert.strictEqual(p.drafts[0].b, 10000);
  assert.ok(p.drafts[0].d.indexOf('[Регулярний] Оренда: 12.2026 · ') === 0, p.drafts[0].d);
  assert.ok(/^«Оренда» 25\.12: 10 000 ₴, раніше на 9 дн\.$/.test(p.planDone[0]), p.planDone[0]);
  assert.strictEqual(p.learn.length, 0, 'далеко від дати й без правила: отримувача не запам\'ятовуємо');
  p = run([op('a2', -9600)], [rent()]);
  assert.strictEqual(p.closes.length, 0);
  assert.ok(/💡 схоже на план «Оренда» 25\.12 \(10 000 ₴\): оберіть категорію «Оренда житла»/.test(p.drafts[0].d), p.drafts[0].d);
  assert.ok(/^переказ 9 600 ₴ 16\.12 «Переказ на картку»: план не знайшов, схожий «Оренда» 25\.12/.test(p.planMiss[0]), p.planMiss[0]);
  // дві зарплати (15-го й в останній день): план на 28-ме, оплата 2-го (до зарплати 15-го) теж виконує план місяця
  p = run([op('a3', -10000, { key: '2026-12-02' })], [rent({ key: '2026-12-28', ajKey: '2026-12-15' })]);
  assert.strictEqual(p.closes.length, 1, '2-го за план 28-го: місяць плану');
  p = run([op('a4', -10000, { key: '2026-11-27' })], [rent({ key: '2026-12-28', ajKey: '' })]);
  assert.strictEqual(p.closes.length, 1, 'зарплата в останній день: з 26-го попереднього місяця');
  p = run([op('a5', -10000, { key: '2026-11-20' })], [rent({ key: '2026-12-28', ajKey: '' })]);
  assert.strictEqual(p.closes.length, 0, 'раніше за місяць плану: ні');
  p = run([op('a6', -10000, { key: '2027-01-03' })], [rent()]);
  assert.strictEqual(p.closes.length, 0, 'пізніше на 9 днів без відомого отримувача: ні');
  assert.strictEqual(c.planEarly_('2026-12-28', '2026-12-15'), '2026-11-26');
  assert.strictEqual(c.planEarly_('2026-12-28', '2026-11-15'), '2026-11-10', 'період від зарплати ще раніше');
});

t('ви самі поставили плану «✅ факт», а банк приніс оплату: рядок стає «☑ план виконано» (дата й сума плану), факт з банку окремим рядком, без дубля', () => {
  const env = setup(), run = pure(env, '2026-12-16');
  let p = run([op('f1', -10150)], [rent({ e: FACT, f: '🕳 дірка', g: 'Я' })]);
  assert.strictEqual(p.marks.length, 0); assert.strictEqual(p.drafts.length, 1);
  assert.strictEqual(JSON.stringify([p.drafts[0].b, p.drafts[0].c, p.drafts[0].f, p.drafts[0].g, p.drafts[0].bank[0]]), JSON.stringify([10150, 'Оренда житла', '🕳 дірка', 'Я', 'f1']));
  assert.strictEqual(JSON.stringify(p.closes), JSON.stringify([{ row: 60, d: '[Регулярний] Оренда: 12.2026 · ✓ факт 16.12.2026 · 10 150 ₴' }]));
  p = run([op('f2', -10000)], [rent({ e: FACT, d: '[Регулярний] Оренда: 12.2026 · мій коментар' })]);
  assert.strictEqual(p.closes.length, 0, 'коментар змінено: це ваш рядок, не чіпаємо');
  p = run([op('f3', -10000, { key: '2026-12-25' })], [rent({ e: FACT, key: '2026-12-25' })]);
  assert.strictEqual(p.closes.length, 1, 'та сама дата й сума: теж план, не «ваш рядок»');
});

t('Б: «Назва в банку» запам\'ятовується (та сама сума ±5 днів), далі цьому отримувачу план закривається за будь-якої суми й навіть на 9 днів пізніше; інший отримувач: ні', () => {
  const env = setup(), c = env.ctx, run = pure(env, '2026-12-24');
  let regs = { 'Оренда': { bank: '' } };
  let p = run([op('b0', -10200, { counterName: 'ОЛЕНА КОВАЛЕНКО' })], [rent()], { regs: regs });
  assert.strictEqual(p.closes.length, 1); assert.strictEqual(p.learn.length, 0, '+2 %: план виконано, але отримувача не запам\'ятовуємо (міг бути випадковий переказ)');
  p = run([op('b1', -10000, { counterName: 'ОЛЕНА КОВАЛЕНКО' })], [rent()], { regs: regs });
  assert.strictEqual(p.closes.length, 1);
  assert.strictEqual(JSON.stringify(p.learn), JSON.stringify([{ name: 'Оренда', bank: 'ОЛЕНА КОВАЛЕНКО' }]));
  assert.strictEqual(regs['Оренда'].bank, 'ОЛЕНА КОВАЛЕНКО', 'наступні операції цього імпорту вже знають');
  p = run([op('b2', -10000)], [rent()], { regs: { 'Оренда': { bank: '' } } });
  assert.strictEqual(p.learn.length, 0, '«Переказ на картку» без імені: нічого запам\'ятовувати');
  regs = { 'Оренда': { bank: 'Олена Коваленко' } };
  p = run([op('b3', -12500, { counterName: 'ОЛЕНА КОВАЛЕНКО', key: '2026-12-18' })], [rent()], { regs: regs });
  assert.strictEqual(p.closes.length, 1, '+25 % і на 7 днів раніше: відомий отримувач'); assert.strictEqual(p.drafts[0].b, 12500);
  assert.ok(/план 10 000 ₴, \+2 500 ₴/.test(p.planDone[0]), p.planDone[0]);
  p = run([op('b4', -10000, { description: 'Олена Коваленко', key: '2027-01-03' })], [rent()], { regs: regs });
  assert.strictEqual(p.closes.length, 1, 'на 9 днів пізніше: відомий отримувач (до 15 днів)');
  p = run([op('b5', -10000, { counterName: 'ІГОР ТЕСТЕНКО' })], [rent()], { regs: regs });
  assert.strictEqual(p.closes.length, 0, 'інший отримувач з тією ж сумою: не цей план');
  assert.ok(c.payeeSame_('Олена К.', 'олена к') && c.payeeSame_('ОЛЕНА', 'Олена Коваленко') && !c.payeeSame_('Переказ на картку', 'На картку 5375'));
  assert.strictEqual(c.payeeShow_('', 'На банку «Відпустка» 1234 5678'), 'На банку «Відпустка»');
  assert.strictEqual(c.payeeKey_('Переказ на картку **** 4321'), '');
});

t('Г: менша сума відомому отримувачу: частина, план на залишок; друга частина того ж імпорту виконує план; один переказ на два плани', () => {
  const env = setup(), c = env.ctx, run = pure(env, '2026-12-20'), regs = () => ({ 'Оренда': { bank: 'Олена Коваленко' } });
  let p = run([op('g1', -4000, { counterName: 'Олена Коваленко' })], [rent()], { regs: regs() });
  assert.strictEqual(p.closes.length, 0); assert.strictEqual(p.drafts.length, 1); assert.strictEqual(p.stats.partial, 1);
  assert.ok(p.drafts[0].d.indexOf('[Регулярний] Оренда: 12.2026 · частина · ') === 0, p.drafts[0].d);
  assert.strictEqual(p.drafts[0].c, 'Оренда житла'); assert.strictEqual(p.drafts[0].e, FACT);
  assert.strictEqual(JSON.stringify(p.shrinks), JSON.stringify([{ row: 60, b: 6000 }]));
  assert.strictEqual(p.planDone[0], '«Оренда» 25.12: частина 4 000 ₴ з 10 000 ₴, лишилось 6 000 ₴');
  p = run([op('g2', -4000, { counterName: 'Олена Коваленко', time: 1 }), op('g3', -6500, { counterName: 'Олена Коваленко', time: 2 })], [rent()], { regs: regs() });
  assert.strictEqual(p.stats.partial, 1); assert.strictEqual(p.closes.length, 1); assert.strictEqual(p.drafts[1].b, 6500, 'залишок сплачено');
  assert.strictEqual(p.shrinks.length, 0, 'план виконано: зменшувати вже нічого (сума плану лишається 10 000 для «📏 План і факт»)');
  // два плани: оренда 10 000 (25.12) і комуналка 1 500 (20.12) одним переказом 11 500
  const util = row({ row: 61, key: '2026-12-20', b: 1500, c: 'Комуналка', d: '[Регулярний] Комуналка: 12.2026', e: REG, ajKey: '2026-12-15' });
  // 0.5.27 (B-66): без відомого отримувача й слів з коментаря пара лише тоді, коли обидва плани в межах ±5 днів від переказу
  p = run([op('g4', -11500, { key: '2026-12-18' })], [rent(), util]);
  assert.strictEqual(p.closes.length, 0, 'оренда за 7 днів: випадковий збіг сум не пара'); assert.ok(p.drafts[0].d.indexOf('разом з') < 0, p.drafts[0].d);
  p = run([op('g4', -11500, { key: '2026-12-18', comment: 'оренда і комуналка' })], [rent(), util]);
  assert.strictEqual(p.closes.length, 2, 'плани названо в коментарі: пара й за 7 днів');
  p = run([op('g4', -11500, { key: '2026-12-20' })], [rent(), util]);
  assert.strictEqual(p.closes.length, 2); assert.strictEqual(p.stats.plans, 2);
  assert.strictEqual(JSON.stringify(p.drafts.map(x => [x.c, x.b, x.bank[0], x.bank[2]])), JSON.stringify([['Комуналка', 1500, 'g4', -11500], ['Оренда житла', 10000, 'g4#2', 0]]));
  assert.strictEqual(JSON.stringify(p.closes.map(x => x.row)), '[61,60]');
  assert.ok(/ · разом з «Оренда» · /.test(p.drafts[0].d) && / · разом з «Комуналка» · /.test(p.drafts[1].d));
  assert.strictEqual(p.planDone[0], '«Комуналка» 20.12 і «Оренда» 25.12 одним переказом 11 500 ₴');
  // ця сама операція знову: без «⚠️ сума в банку», другий рядок не зникає як «скасований»
  const j = [row({ row: 71, key: '2026-12-20', b: 1500, c: 'Комуналка', d: p.drafts[0].d, e: DRAFT, bank: ['g4', 'Переказ на картку', -11500, 4829, '', ''] }),
    row({ row: 72, key: '2026-12-20', b: 10000, c: 'Оренда житла', d: p.drafts[1].d, e: DRAFT, bank: ['g4#2', 'Переказ на картку', 0, 4829, '', ''] })];
  p = run([op('g4', -11500, { key: '2026-12-20' })], j, { coverFrom: '2026-12-19', coverTo: '2026-12-21' });
  assert.strictEqual(p.stats.changed + p.updates.length + p.vanish.length + p.drafts.length, 0, JSON.stringify([p.stats.changed, p.updates, p.vanish]));
  assert.ok(!c.histMap_(j.map(x => Object.assign({}, x, { e: FACT })))['+переказ на картку'], 'другий рядок (0) не в історії');
});

t('В і «два однакові плани»: зарплата з категорією за правилом виконує план за будь-якої суми (різниця у звіті); два плани з тією ж сумою різних категорій: не вгадуємо', () => {
  const env = setup(), c = env.ctx, run = pure(env, '2026-12-15');
  const sal = row({ row: 62, key: '2026-12-15', b: 20000, c: 'Зарплата', d: '[Регулярний] Зарплата: 12.2026', e: REG, ajKey: '2026-12-15' });
  const pay = { description: 'ТОВ «Тест»', comment: 'заробітна плата за 11.2026', counterName: 'ТОВ «ТЕСТ»' };
  let p = run([op('v1', 35000, pay)], [sal]);
  assert.strictEqual(p.closes.length, 1); assert.strictEqual(p.drafts[0].b, 35000);
  assert.strictEqual(p.planDone[0], '«Зарплата» 15.12: 35 000 ₴ (план 20 000 ₴, +15 000 ₴)');
  p = run([op('v2', 35000, { description: 'Олена К.' })], [sal]);
  assert.strictEqual(p.closes.length, 0, 'надходження без правила: як раніше ±10 %');
  p = run([op('v5', 20000, pay)], [row({ row: 67, key: '2026-12-31', b: 20000, c: 'Зарплата', d: '[Регулярний] ЗП в останній день: 12.2026', e: REG, ajKey: '2026-12-15' })]);
  assert.strictEqual(p.closes.length, 0, 'зарплата 15-го не закриває план зарплати 31-го (надходження раніше не шукаємо)');
  const a = row({ row: 63, key: '2026-12-20', b: 600, c: 'Заощадження', d: '[Регулярний] 3 % собі: 12.2026', e: REG });
  const b = row({ row: 64, key: '2026-12-20', b: 600, c: 'Благодійність', d: '[Регулярний] 3 % на добро: 12.2026', e: REG });
  p = c.planImport_(Object.assign({ items: [op('v3', -600)], journal: [a, b], logged: new Set(), rules: c.readRules_(env.ss), dateOf: () => '2026-12-20', timeOf: () => '',
    acc: { name: 'Mono', kind: 'основна картка', who: '' }, types: c.catTypes_(env.ss), autoFact: true }));
  assert.strictEqual(p.closes.length, 0);
  assert.ok(/💡 підходить до двох планів: «3 % собі» \(Заощадження\) і «3 % на добро» \(Благодійність\): оберіть категорію/.test(p.drafts[0].d), p.drafts[0].d);
  assert.ok(/підходить до двох планів/.test(p.planMiss[0]));
  p = c.planImport_({ items: [op('v4', -600)], journal: [a, Object.assign({}, b, { c: 'Заощадження' })], logged: new Set(), rules: c.readRules_(env.ss), dateOf: () => '2026-12-20',
    timeOf: () => '', acc: { name: 'Mono', kind: 'основна картка', who: '' }, types: c.catTypes_(env.ss), autoFact: true });
  assert.strictEqual(p.closes.length, 1, 'та сама категорія: байдуже, який');
});

t('Д: переказ на свою іншу картку виконує план з тією ж сумою (факт з категорією плану), пара на іншій картці лишається «між своїми»; у зворотному порядку теж', () => {
  const env = setup(), c = env.ctx, run = pure(env, '2026-12-16');
  const save = row({ row: 65, key: '2026-12-17', b: 5000, c: 'Заощадження', d: '[Регулярний] Відкласти: 12.2026', e: REG });
  const inc = row({ row: 50, b: 5000, c: '↔ Переказ (уточніть)', e: DRAFT, bank: ['pb:1', 'З картки Mono', 5000, 4829, '', ''], acct: 'Скарбничка' });
  let p = run([op('d1', -5000)], [save, inc]);
  assert.strictEqual(p.closes.length, 1); assert.strictEqual(p.drafts[0].c, 'Заощадження'); assert.strictEqual(p.stats.own, 1);
  assert.strictEqual(JSON.stringify(p.recats), JSON.stringify([{ row: 50, c: 'Переказ між своїми рахунками', e: FACT }]));
  p = run([op('d2', -4800)], [save, Object.assign({}, inc, { b: 4800, bank: ['pb:2', 'З картки Mono', 4800, 4829, '', ''] })]);
  assert.strictEqual(p.closes.length, 0, 'між своїми лише та сама сума'); assert.strictEqual(p.drafts[0].c, 'Переказ між своїми рахунками');
  assert.ok(/💡 схоже на план «Відкласти»/.test(p.drafts[0].d));
  p = run([op('d5', -4300)], [save, Object.assign({}, inc, { b: 4300, bank: ['pb:5', 'З картки Mono', 4300, 4829, '', ''] })]);
  assert.ok(p.drafts[0].c === 'Переказ між своїми рахунками' && p.drafts[0].d.indexOf('💡') < 0, 'інша сума (понад 10 %): просто переказ');
  // версія 0.5.26: переказ на свою картку не витрата: план «Комуналка» з тією ж сумою чекає свого платежу; план боргу (погасити іншу картку) закривається
  const other = (c1, name) => Object.assign({}, save, { row: 67, c: c1, d: '[Регулярний] ' + name + ': 12.2026' });
  p = run([op('d3', -5000)], [other('Комуналка', 'Комуналка'), inc]);
  assert.strictEqual(p.closes.length, 0); assert.strictEqual(p.drafts[0].c, 'Переказ між своїми рахунками'); assert.ok(p.drafts[0].d.indexOf('💡') < 0, p.drafts[0].d);
  p = run([op('d4', -5000)], [other('Кредит / розстрочка', 'Інша картка'), inc]);
  assert.strictEqual(p.closes.length, 1); assert.strictEqual(p.drafts[0].c, 'Кредит / розстрочка');
  // спершу основна картка виконала план, потім прийшла скарбничка: пара, але факт плану не перефарбовуємо
  const took = row({ row: 66, b: 5000, c: 'Заощадження', d: '[Регулярний] Відкласти: 12.2026 · Переказ на картку', e: FACT, bank: ['d1', 'Переказ на картку', -5000, 4829, '', ''] });
  p = c.planImport_({ items: [op('pb:3', 5000, { description: 'З картки Mono' })], journal: [took], logged: new Set(), rules: c.readRules_(env.ss), dateOf: () => '2026-12-16',
    timeOf: () => '', acc: { name: 'Скарбничка', kind: 'інша картка', who: '' }, types: c.catTypes_(env.ss), autoFact: true });
  assert.strictEqual(p.drafts[0].c, 'Переказ між своїми рахунками'); assert.strictEqual(p.recats.length, 0);
});

t('«Погашення наступного платежу X»: найближчий несплачений план X, навіть наступного місяця; звичайне «Погашення X» лише ±10 днів', () => {
  const env = setup(), c = env.ctx, k = '2026-11-30';
  const jr = o => row(Object.assign({ c: 'Кредит / розстрочка', e: REG }, o));
  const ctx = (items, journal) => ({ items: items, journal: journal, logged: new Set(), rules: c.readRules_(env.ss), dateOf: () => k, timeOf: () => '',
    acc: { name: 'Mono', kind: 'основна картка', who: '' }, types: c.catTypes_(env.ss), autoFact: true,
    debts: [{ row: 9, name: 'MEBLIMAX', bank: 'MEBLIMAX', dir: 'я винен', kind: 'частинами', monthly: 300, cat: 'Кредит / розстрочка', closed: '' }] });
  const dec = jr({ row: 80, key: '2026-12-28', b: 300, d: '[Регулярний] MEBLIMAX: 12.2026' }), jan = jr({ row: 81, key: '2027-01-28', b: 300, d: '[Регулярний] MEBLIMAX: 01.2027' });
  let p = c.planImport_(ctx([{ id: 'n1', time: 1, amount: -30000, description: 'Погашення наступного платежу MEBLIMAX - monomarket', mcc: 0 }], [jan, dec]));
  assert.strictEqual(JSON.stringify(p.closes.map(x => x.row)), '[80]', 'найближчий план, 28 днів уперед');
  assert.ok(p.drafts[0].d.indexOf('[Регулярний] MEBLIMAX: 12.2026 · ') === 0, p.drafts[0].d);
  p = c.planImport_(ctx([{ id: 'n2', time: 2, amount: -30000, description: 'Погашення MEBLIMAX - monomarket', mcc: 0 }], [jan, dec]));
  assert.strictEqual(p.closes.length, 0, 'звичайне погашення: лише ±10 днів');
  assert.ok(p.drafts[0].d.indexOf('[Регулярний] MEBLIMAX: 11.2026 · ') === 0, 'тег місяця оплати, як раніше');
});

t('синхронізація «Регулярних»: факт раніше, у місяці плану, закриває місяць (done: факт і дата); частини додаються (план на залишок, від 90 % сплачено); зарплата за категорією; назва в коментарі; отримувач у «Назву в банку»', () => {
  const env = setup(), c = env.ctx, types = c.catTypes_(env.ss), today = '2026-12-17', hz = '2027-01-31';
  const rule = o => Object.assign({ i: 0, name: 'Оренда', cat: 'Оренда житла', amt: 10000, day: 25, per: 'щомісяця', from: '', to: '', who: '', on: true, debt: false, budget: false,
    bank: '', kind: 'платіж' }, o);
  const fact = o => row(Object.assign({ row: 70, key: '2026-12-16', b: 10000, c: 'Оренда житла', e: FACT, bank: ['m1', 'Олена К.', -10000, 4829, '', ''] }, o));
  const key = '[Регулярний] Оренда: 12.2026';
  let w = c.regWanted_([rule()], [rent(), fact({ d: 'Олена К.' })], today, hz, types);
  assert.ok(w.paid.indexOf(key) >= 0 && !w.want.some(x => x.key === key), JSON.stringify(w.want));
  assert.strictEqual(w.state[0].learn, 'Олена К.');
  assert.strictEqual(JSON.stringify(w.done), JSON.stringify([{ key: key, rule: 0, plan: null, fact: 10000, date: '2026-12-16' }]));
  const light = rule({ i: 1, name: 'Світло', amt: 9000, day: 16 });
  w = c.regWanted_([rule(), light], [rent(), fact({ d: 'Олена К.' })], today, hz, types);
  assert.ok(w.paid.indexOf(key) < 0 && w.paid.indexOf('[Регулярний] Світло: 12.2026') >= 0, 'факт ±5 днів від дати іншого правила тієї ж категорії: його, не «раніше» оренди');
  w = c.regWanted_([rule()], [rent({ ajKey: '' }), fact({ key: '2026-12-02' })], today, hz, types);
  assert.ok(w.paid.indexOf(key) >= 0, 'без AJ: місяць плану (2-го за план 25-го)');
  w = c.regWanted_([rule()], [rent({ ajKey: '' }), fact({ key: '2026-11-20' })], today, hz, types);
  assert.ok(w.want.some(x => x.key === key), 'раніше за місяць плану: ні');
  w = c.regWanted_([rule(), light], [rent(), fact({ b: 3000, d: 'Оренда за грудень' })], today, hz, types);
  assert.ok(w.paid.indexOf(key) >= 0, 'назва правила в коментарі: саме цей план, будь-яка сума');
  w = c.regWanted_([rule()], [rent(), fact({ b: 4000, d: key + ' · частина · Олена К.' })], today, hz, types);
  assert.strictEqual(w.want.find(x => x.key === key).amount, 6000);
  w = c.regWanted_([rule()], [rent(), fact({ b: 4000, d: key + ' · частина · Олена К.' }), fact({ row: 71, key: '2026-12-17', b: 5100, d: key + ' · частина · Олена К.' })], today, hz, types);
  assert.ok(w.paid.indexOf(key) >= 0, '9 100 з 10 000 (від 90 %)');
  assert.strictEqual(JSON.stringify(w.done), JSON.stringify([{ key: key, rule: 0, plan: 10000, fact: 9100, date: '2026-12-17' }]), 'план повний, факт разом з частинами');
  w = c.regWanted_([rule({ bank: 'Олена К.' })], [rent(), fact({ b: 12900, d: 'Олена К.' })], today, hz, types);
  assert.ok(w.paid.indexOf(key) >= 0, 'відомий отримувач: +29 %');
  const sal = rule({ name: 'Зарплата', cat: 'Зарплата', amt: 20000, day: 15 });
  const sk = '[Регулярний] Зарплата: 12.2026', sp = row({ row: 80, key: '2026-12-15', b: 20000, c: 'Зарплата', d: sk, e: REG });
  w = c.regWanted_([sal], [sp, fact({ key: '2026-12-15', b: 35000, c: 'Зарплата', bank: ['s1', 'ТОВ «Тест»', 35000, 4829, '', ''] })], today, hz, types);
  assert.ok(w.paid.indexOf(sk) >= 0, 'зарплата: будь-яка сума');
  w = c.regWanted_([sal], [sp, fact({ key: '2026-12-15', b: 35000, c: 'Зарплата' })], today, hz, {});
  assert.ok(w.paid.indexOf(sk) < 0, 'без типу (не надходження): ±25 %');
  // дві зарплати (15-го й в останній день): зарплата за минулий місяць не закриває план зарплати цього (надходження лише ±5 днів, не «раніше в місяці»)
  const last = rule({ i: 2, name: 'ЗП в останній день', cat: 'Зарплата', amt: 22000, day: 31 }), mid = rule({ i: 3, name: 'ЗП 15-го', cat: 'Зарплата', amt: 22000, day: 15 });
  const lk = '[Регулярний] ЗП в останній день: 11.2026', lp = row({ row: 81, key: '2026-11-30', b: 22000, c: 'Зарплата', d: lk, e: REG, ajKey: '2026-11-30' });
  const f31 = fact({ row: 90, key: '2026-10-31', b: 22000, c: 'Зарплата', bank: ['s31', 'ТОВ «Тест»', 22000, 4829, '', ''] });
  const f13 = fact({ row: 91, key: '2026-11-13', b: 22000, c: 'Зарплата', bank: ['s13', 'ТОВ «Тест»', 22000, 4829, '', ''] });
  w = c.regWanted_([last, mid], [lp, f31, f13], '2026-11-30', hz, types);
  assert.ok(w.paid.indexOf(lk) < 0 && w.want.some(x => x.key === lk), 'план зарплати сьогодні лишається, поки її немає: ' + JSON.stringify(w.paid));
  assert.ok(w.paid.indexOf('[Регулярний] ЗП 15-го: 11.2026') >= 0, 'зарплата 13-го: план 15-го');
  w = c.regWanted_([last, mid], [lp, f31, f13, fact({ row: 92, key: '2026-11-30', b: 21800, c: 'Зарплата', bank: ['s30', 'ТОВ «Тест»', 21800, 4829, '', ''] })], '2026-11-30', hz, types);
  assert.ok(w.paid.indexOf(lk) >= 0, 'прийшла: план виконано');
});

t('Е: «💡 схоже, вже сплачено» в «Прогнозі» плану (службова Z), зникає, коли переказу дали іншу категорію; звіт імпорту й Telegram', () => {
  const env = setup(), c = env.ctx, j = env.ss.getSheetByName('Журнал'), today = day(env, 0);
  const k = j.getRange('K5').getFormula();
  assert.ok(/LEFT\(Z5,5\)="схоже","💡 "&Z5,IF\(OR\(LEFT\(Z5,1\)="✎",LEFT\(Z5,1\)="◔"\),Z5,""\)\),""\)\)\)\)$/.test(k), k.slice(-120));   // 0.5.21 (B-16): «✎ ваша сума …»; 0.5.28 (B-38): «◔ сплачено … з …»
  const reg = env.ss.getSheetByName('Регулярні'), r0 = 5 + reg.getRange('A5:A60').getValues().findIndex(r => !r[0]);
  const pd = day(env, 9);
  reg.getRange(r0, 1, 1, 5).setValues([['Оренда', 'Оренда житла', 10000, Number(pd.slice(8)), 'щомісяця']]);
  c.regPlansSync_(env.ss);
  const plan = () => c.readJournal_(env.ss).find(o => o.e === REG && o.d.indexOf('[Регулярний] Оренда:') === 0 && o.key === pd);
  const D = x => env.Utilities.parseDate(x, 'Europe/Kiev', 'yyyy-MM-dd');
  j.getRange(plan().row, env.colNum('AJ')).setValue(D(day(env, -1)));         // період від учорашньої зарплати (формул мок не рахує)
  // переказ 9 000 сьогодні: не та сума для «раніше» (±1 %): лише підказка в чернетці, у звіті й у плані
  env.state.items = [{ id: 'h1', time: sec(env, today, '09:00'), description: 'Переказ на картку', mcc: 4829, amount: -900000, balance: 3100000 }];
  c.connectMono();
  let r = c.importBank_(env.ss);
  assert.strictEqual(r.plans, 0); assert.strictEqual(r.planMiss.length, 1);
  assert.ok(c.importReport_(r).some(x => /^💡 переказ 9 000 ₴ .+план не знайшов, схожий «Оренда»/.test(x)));
  assert.ok(/💡 переказ 9 000 ₴/.test(c.importText_(env.ss, r, { at: '10:00' })));
  j.getRange(plan().row, env.colNum('AJ')).setValue(D(day(env, -1)));
  c.regPlansSync_(env.ss);
  // версія 0.5.21 (B-31): у «Прогнозі» плану раніше ніж за 5 днів до дати лише та сама сума (±1 %) чи відомий отримувач
  assert.strictEqual(plan().bank[1], '', 'за 9 днів до плану й на 10 % менше: без підказки на плані');
  // план за 3 дні, сума в межах ±10 % (версія 0.5.29, B-49; було ±25 %): підказка
  const r1 = 5 + reg.getRange('A5:A60').getValues().findIndex(r => !r[0]), kd = day(env, 3);
  reg.getRange(r1, 1, 1, 5).setValues([['Комуналка', 'Комуналка', 8500, Number(kd.slice(8)), 'щомісяця']]);
  c.regPlansSync_(env.ss);
  const near = () => c.readJournal_(env.ss).find(o => o.e === REG && o.d.indexOf('[Регулярний] Комуналка:') === 0 && o.key === kd);
  assert.ok(/^схоже, вже сплачено: \d\d\.\d\d 9 000 ₴ «Переказ на картку»: оберіть там категорію «Комуналка», і план закриється$/.test(near().bank[1]), near().bank[1]);
  const dr = c.readJournal_(env.ss).find(o => o.bank[0] === 'h1');
  j.getRange(dr.row, 3).setValue('Подарунки');
  c.regPlansSync_(env.ss);
  assert.strictEqual(near().bank[1], '', 'підказка зникла');
  // переказ 10 000 сьогодні: план на 9 днів пізніше закрито, у звіті й Telegram
  j.getRange(plan().row, env.colNum('AJ')).setValue(D(day(env, -1)));
  env.state.items = [{ id: 'h2', time: sec(env, today, '10:00'), description: 'Переказ на картку', mcc: 4829, amount: -1000000, balance: 2100000 }];
  r = c.importBank_(env.ss);
  assert.strictEqual(r.plans, 1);
  assert.ok(/^«Оренда» \d\d\.\d\d: 10 000 ₴, раніше на 9 дн\.$/.test(r.planDone[0]), r.planDone[0]);
  assert.ok(c.importReport_(r).some(x => /✓ «Оренда» \d\d\.\d\d: 10 000 ₴, раніше на 9 дн\./.test(x)));
  assert.ok(/✓ Закрито планів: 1: «Оренда» /.test(c.importText_(env.ss, r, { at: '10:00' })));
});

t('імпорт: «Назва в банку» записується в «Регулярні» (лише порожня, лише платежі); звіт каже, кого запам\'ятав', () => {
  const env = setup(), c = env.ctx, reg = env.ss.getSheetByName('Регулярні'), today = day(env, 0);
  const r0 = 5 + reg.getRange('A5:A60').getValues().findIndex(r => !r[0]);
  reg.getRange(r0, 1, 1, 5).setValues([['Оренда', 'Оренда житла', 10000, Number(day(env, 1).slice(8)), 'щомісяця']]);
  c.regPlansSync_(env.ss);
  env.state.items = [{ id: 'n1', time: sec(env, today, '09:00'), description: 'Переказ на картку', counterName: 'ОЛЕНА КОВАЛЕНКО', mcc: 4829, amount: -1000000, balance: 3000000 }];
  c.connectMono();
  const r = c.importBank_(env.ss);
  assert.strictEqual(r.plans, 1);
  const at = 5 + reg.getRange('A5:A60').getValues().findIndex(x => x[0] === 'Оренда');            // порядок рядків наводить синхронізація
  assert.strictEqual(reg.getRange(at, 14).getValue(), 'ОЛЕНА КОВАЛЕНКО');
  assert.ok(c.importReport_(r).some(x => /🔁 Запам'ятав отримувача .+Оренда: ОЛЕНА КОВАЛЕНКО/.test(x)));
  assert.strictEqual(reg.getRange(4, 14).getValue(), 'Назва в банку (магазин чи отримувач)');
  assert.strictEqual(JSON.stringify(c.regLearnBank_(env.ss, [{ name: 'Оренда', bank: 'ІНШИЙ' }])), '[]', 'уже є: не перезаписуємо');
});

t('назва «наступного платежу X»: «Погашення наступного платежу X» це магазин X; старий рядок «наступного платежу X» знаходиться; крок 38 перейменовує його й теги; сплачене від «З»; ⚠️ коли сплачено куди більше', () => {
  const env = setup(), c = env.ctx;
  assert.strictEqual(JSON.stringify(c.partsOf_('Погашення наступного платежу MEBLIMAX')), JSON.stringify({ kind: 'pay', shop: 'MEBLIMAX', mono: false, next: true }));
  assert.strictEqual(c.partsOf_('Погашення наступного платежу - monomarket').shop, '');
  const old = { row: 9, name: 'наступного платежу MEBLIMAX', bank: 'наступного платежу MEBLIMAX', dir: 'я винен', kind: 'частинами', monthly: 300, cat: 'Кредит / розстрочка', closed: '' };
  const other = { row: 10, name: 'TECHNOMIX', bank: 'TECHNOMIX', dir: 'я винен', kind: 'частинами', monthly: 900, cat: 'Кредит / розстрочка', closed: '' };
  assert.strictEqual(c.partsDebt_([old, other], c.partsOf_('Погашення наступного платежу MEBLIMAX - monomarket'), 300).name, old.name);
  assert.strictEqual(c.partsDebt_([old, other], c.partsOf_('Погашення наступного платежу - monomarket'), 900), null, 'без магазину: не «наступного платежу …» за початком');
  // крок 38: перейменування
  const reg = env.ss.getSheetByName('Регулярні'), j = env.ss.getSheetByName('Журнал'), D = x => env.Utilities.parseDate(x, 'Europe/Kiev', 'yyyy-MM-dd');
  const r0 = 5 + reg.getRange('A5:A60').getValues().findIndex(r => !r[0]);
  reg.getRange(r0, 1, 1, 16).setValues([['наступного платежу MEBLIMAX', 'Кредит / розстрочка', 304.17, 1, 'щомісяця', D('2026-11-01'), '', '', 'так', '', 'частинами', 1825, 0,
    'наступного платежу MEBLIMAX', '', '']]);
  j.getRange('A5:E7').setValues([[D('2026-11-01'), 304.17, 'Кредит / розстрочка', '[Регулярний] наступного платежу MEBLIMAX: 11.2026 · Погашення', FACT],
    [D('2026-09-01'), 35000, 'Кредит / розстрочка', '[Регулярний] наступного платежу MEBLIMAX: 09.2026 · Погашення', FACT],
    [D('2026-11-02'), 50, 'Кава та перекуси', '[Регулярний] наступного платежу MEBLIMAXX: інше', FACT]]);
  const out = c.stepPlanMatch38_(env.ss);
  assert.ok(out.some(x => /«наступного платежу MEBLIMAX» → «MEBLIMAX»/.test(x)), out.join('\n'));
  const at = 5 + reg.getRange('A5:A60').getValues().findIndex(x => x[0] === 'MEBLIMAX');              // порядок рядків наводить синхронізація
  assert.ok(at > 4); assert.strictEqual(reg.getRange(at, 14).getValue(), 'MEBLIMAX');
  const d = j.getRange('D5:D3004').getValues().map(x => x[0]).filter(x => /MEBLIMAX/.test(x));
  assert.ok(d.some(x => x.indexOf('[Регулярний] MEBLIMAX: 11.2026 · ') === 0) && d.some(x => x.indexOf('[Регулярний] MEBLIMAX: 09.2026 · ') === 0), JSON.stringify(d));
  assert.ok(d.indexOf('[Регулярний] наступного платежу MEBLIMAXX: інше') >= 0, 'інша назва не чіпається');
  assert.ok(!d.some(x => /^\[Регулярний\] наступного платежу MEBLIMAX:/.test(x)), JSON.stringify(d));
  // сплачене від «З» (−10 днів): 35 000 за вересень не рахується
  const rule = c.regList_(env.ss).find(x => x.name === 'MEBLIMAX'), rows = c.readJournal_(env.ss), st = {};
  c.regDebtWanted_(rule, rows, rows.filter(o => !o.blank && Number(o.b) > 0 && o.e === FACT), {}, '2026-11-20', '2026-12-31', [], [], st);
  assert.strictEqual(st.paid, 304.17);
  assert.ok(/^⚠️ сплачено 35 304 ₴ при «Сумі всього» 1 825 ₴: перевірте в журналі рядки з «\[Регулярний\] MEBLIMAX:»$/.test(
    c.regStateText_(rule, { left: 0, paid: 35304.17, bodyPaid: 35304.17 }, '2026-11-20', '2026-12-31', [])));
  assert.ok(/^✓ сплачено повністю/.test(c.regStateText_(rule, { left: 0, paid: 1825, bodyPaid: 1825 }, '2026-11-20', '2026-12-31', [])));
});

t('крок 38 на старій таблиці: «Прогноз» без підказки → з підказкою; заголовок N; крок зроблено', () => {
  const env = setup(), c = env.ctx, j = env.ss.getSheetByName('Журнал'), reg = env.ss.getSheetByName('Регулярні');
  const strip = f => f.replace(/,IF\(M(\d+)=1,IF\(LEFT\(Z\1,5\)="схоже","💡 "&Z\1,IF\(OR\(LEFT\(Z\1,1\)="✎",LEFT\(Z\1,1\)="◔"\),Z\1,""\)\),""\)\)\)\)$/, ')))');   // з 0.5.21 і «✎», з 0.5.28 і «◔»
  [5, 3004].forEach(r => j.getRange('K' + r).setFormula(strip(j.getRange('K' + r).getFormula())));
  assert.ok(!/LEFT\(Z5/.test(j.getRange('K5').getFormula()));
  reg.getRange(4, 14).setValue('Назва в банку (з опису Mono)');
  env.docProps.setProperty('schema_v', '37');
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 38).done(env.ss), false);
  assert.strictEqual(c.schemaTick_(env.ss), true);
  assert.ok(/LEFT\(Z5,5\)="схоже"/.test(j.getRange('K5').getFormula()) && /LEFT\(Z3004,5\)="схоже"/.test(j.getRange('K3004').getFormula()));
  assert.strictEqual(reg.getRange(4, 14).getValue(), 'Назва в банку (магазин чи отримувач)');
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 38).done(env.ss), true);
});

t('☑ план виконано в журналі: M = 3 (ні в «мої», ні в статистику), J і K порожні, сірий; зарплатою, що відкриває період, не буває; банк не бере його за «ваш рядок»', () => {
  const env = setup(), c = env.ctx, j = env.ss.getSheetByName('Журнал');
  const f = col => j.getRange(col + '5').getFormula();
  assert.ok(f('M').indexOf('IF(OR(E5="☑ план виконано",E5="⏳ чекаємо"),3,') > 0, f('M'));
  assert.ok(f('J').indexOf('=IF(M5=3,"",') === 0 && f('K').indexOf('IF(OR(M5=3,J5="до старту"),"",') > 0, 'K порожній і в рядках до старту обліку');
  assert.ok(/'Журнал'!\$M\$5:\$M\$3004,"<>3",'Журнал'!\$M\$5:\$M\$3004,IF\(M5=1,"<>9","<>1"\)\)/.test(f('AJ')), f('AJ'));
  assert.ok(/\$M\$5:\$M\$3004,"<>3",'Журнал'!\$M\$5:\$M\$3004,"<>1"\)/.test(env.ss.getSheetByName('Дні').getRange('I6').getFormula()), '«Дні»: період без виконаних планів');
  const cf = j.cf.find(x => x.spec.formula === '=$M5=3');
  assert.ok(cf && cf.spec.ranges[0].getA1Notation() === 'A5:K3004' && cf.spec.setFontColor === '#9aa0a6', 'сірий');
  assert.ok(j.getRange('E5').getDataValidation().getCriteriaValues()[0].indexOf('☑ план виконано') >= 0);
  // readJournal_: статус сам дає M = 3 (навіть до перерахунку формул); «ваш рядок» з тією ж сумою й датою: не він
  const D = x => env.Utilities.parseDate(x, 'Europe/Kiev', 'yyyy-MM-dd');
  j.getRange('A5:E5').setValues([[D('2026-12-16'), 10000, 'Оренда житла', '[Регулярний] Оренда: 12.2026 · ✓ факт 16.12.2026 · 10 000 ₴', '☑ план виконано']]);
  const o = c.readJournal_(env.ss)[0];
  assert.strictEqual(o.m, 3);
  assert.strictEqual(c.findManual_([o], {}, 10000, -10000, '2026-12-16'), null);
  assert.ok(c.isDone_(o.e) && !c.isPlan_(o.e));
});

t('синхронізація: план, який закрив факт, стає «☑ план виконано» (сума плану, у коментарі факт); факт прибрали: знову план; імпорт пише виконаний план одразу', () => {
  const env = setup(), c = env.ctx, j = env.ss.getSheetByName('Журнал'), reg = env.ss.getSheetByName('Регулярні'), today = day(env, 0);
  const r0 = 5 + reg.getRange('A5:A60').getValues().findIndex(r => !r[0]), pd = day(env, 9);
  reg.getRange(r0, 1, 1, 5).setValues([['Оренда', 'Оренда житла', 10000, Number(pd.slice(8)), 'щомісяця']]);
  c.regPlansSync_(env.ss);
  const key = '[Регулярний] Оренда: ' + pd.slice(5, 7) + '.' + pd.slice(0, 4), D = x => env.Utilities.parseDate(x, 'Europe/Kiev', 'yyyy-MM-dd');
  const row = () => c.readJournal_(env.ss).find(o => o.d === key || o.d.indexOf(key + ' · ') === 0 && (o.e === '☑ план виконано' || o.e === REG));
  const free = c.readJournal_(env.ss).find(o => o.blank).row;
  j.getRange(free, 1, 1, 5).setValues([[D(day(env, 6)), 10300, 'Оренда житла', 'орендодавцю', FACT]]);   // ±5 днів, ±25 %
  c.regPlansSync_(env.ss);
  let p = row();
  assert.strictEqual(p.e, '☑ план виконано'); assert.strictEqual(p.b, 10000); assert.strictEqual(p.key, pd, 'дата плану лишається');
  const dmy = k => k.slice(8) + '.' + k.slice(5, 7) + '.' + k.slice(0, 4);
  assert.strictEqual(p.d, key + ' · ✓ факт ' + dmy(day(env, 6)) + ' · 10 300 ₴');
  assert.ok(!c.readJournal_(env.ss).some(o => o.e === REG && o.d === key), 'плану-дубля немає');
  const fr = c.readJournal_(env.ss).find(o => o.d === 'орендодавцю');
  j.getRange(fr.row, 3).setValue('Подарунки');
  c.regPlansSync_(env.ss);
  p = row();
  assert.strictEqual(p.e, REG); assert.strictEqual(p.d, key, 'факту немає: знову план');
  // імпорт: план виконано одразу, факт окремим рядком
  env.state.items = [{ id: 'i1', time: sec(env, today, '09:00'), description: 'Переказ на картку', mcc: 4829, amount: -1000000, balance: 3000000 }];
  j.getRange(p.row, env.colNum('AJ')).setValue(D(day(env, -1)));
  c.connectMono();
  const r = c.importBank_(env.ss);
  assert.strictEqual(r.plans, 1);
  const rows = c.readJournal_(env.ss), done = rows.find(o => o.e === '☑ план виконано' && o.d.indexOf(key + ' · ✓ факт ') === 0), fact = rows.find(o => o.bank[0] === 'i1');
  assert.ok(done && done.key === pd && done.b === 10000, JSON.stringify(done && [done.key, done.b, done.d]));
  assert.ok(fact && fact.c === 'Оренда житла' && fact.b === 10000 && fact.key === today && fact.d.indexOf(key + ' · ') === 0 && fact.e === FACT);
  c.regPlansSync_(env.ss);
  assert.ok(c.readJournal_(env.ss).filter(o => o.d.indexOf(key) === 0 && o.e === '☑ план виконано').length === 1 && !c.readJournal_(env.ss).some(o => o.e === REG && o.d === key));
});

t('борг: оплата раніше, у місяці плану, з назвою рядка в коментарі закриває саме його план; done для «☑ план виконано»', () => {
  const env = setup(), c = env.ctx, types = c.catTypes_(env.ss);
  const rule = (o) => Object.assign({ i: 0, name: 'MEBLIMAX', cat: 'Кредит / розстрочка', amt: 300, fee: 0, day: 28, per: 'щомісяця', from: '2026-10-28', to: '', who: '', on: true, debt: true,
    budget: false, kind: 'частинами', total: 1800, bank: 'MEBLIMAX', closed: '' }, o);
  const other = rule({ i: 1, name: 'TECHNOMIX', bank: 'TECHNOMIX' });
  const plan = row({ row: 90, key: '2026-12-28', b: 300, c: 'Кредит / розстрочка', d: '[Регулярний] MEBLIMAX: 12.2026', e: REG });
  const plan2 = row({ row: 91, key: '2026-12-28', b: 300, c: 'Кредит / розстрочка', d: '[Регулярний] TECHNOMIX: 12.2026', e: REG });
  const f = row({ row: 70, key: '2026-12-10', b: 300, c: 'Кредит / розстрочка', d: 'переказ за MEBLIMAX', e: FACT });
  const w = c.regWanted_([other, rule()], [plan, plan2, f], '2026-12-12', '2027-01-31', types);
  assert.ok(w.paid.indexOf('[Регулярний] MEBLIMAX: 12.2026') >= 0 && w.paid.indexOf('[Регулярний] TECHNOMIX: 12.2026') < 0, JSON.stringify(w.paid));
  assert.ok(w.done.some(x => x.key === '[Регулярний] MEBLIMAX: 12.2026' && x.fact === 300 && x.date === '2026-12-10'), JSON.stringify(w.done));
  const w2 = c.regWanted_([other, rule()], [plan, plan2, Object.assign({}, f, { d: 'переказ' })], '2026-12-12', '2027-01-31', types);
  assert.ok(w2.paid.indexOf('[Регулярний] MEBLIMAX: 12.2026') < 0, 'без назви раніше за ±5 днів: не вгадуємо');
});

t('«📏 План і факт»: місяці, категорії, правила з порадою; аркуш і Telegram 1-го числа; пропущені', () => {
  const env = setup(), c = env.ctx, types = c.catTypes_(env.ss), today = '2026-12-20';
  const done = (row, key, plan, cat, name, fk, fact) => ({ row: row, key: key, b: plan, c: cat, d: '[Регулярний] ' + name + ': ' + key.slice(5, 7) + '.' + key.slice(0, 4) +
    ' · ✓ факт ' + fk.slice(8) + '.' + fk.slice(5, 7) + '.' + fk.slice(0, 4) + ' · ' + c.money0_(fact), e: '☑ план виконано', bank: ['', '', '', '', '', ''], blank: false });
  const rows = [done(5, '2026-10-28', 10000, 'Оренда житла', 'Оренда', '2026-10-02', 10500), done(6, '2026-11-28', 10000, 'Оренда житла', 'Оренда', '2026-11-03', 10500),
    done(7, '2026-12-28', 10000, 'Оренда житла', 'Оренда', '2026-12-02', 10500), done(8, '2026-12-10', 300, 'Підписки', 'Кіно', '2026-12-10', 300),
    done(9, '2026-12-15', 20000, 'Зарплата', 'Зарплата', '2026-12-14', 21500),
    { row: 10, key: '2026-12-05', b: 700, c: 'Комуналка', d: '[Регулярний] Газ: 12.2026', e: REG, bank: ['', '', '', '', '', ''], blank: false }];
  assert.strictEqual(JSON.stringify(c.doneParse_(rows[0].d)), JSON.stringify({ key: '[Регулярний] Оренда: 10.2026', date: '2026-10-02', fact: 10500 }));
  const s = c.pfStats_(rows, today, types);
  const dec = s.months[0];
  assert.strictEqual(JSON.stringify([dec.ym, dec.n, dec.plan, dec.fact, dec.diff, dec.missed, dec.early]), JSON.stringify(['2026-12', 3, 30300, 32300, 2000, 1, 1]));
  assert.strictEqual(s.months.length, 6);
  assert.strictEqual(s.cats[0].cat, 'Зарплата', 'найбільша різниця вгорі'); assert.strictEqual(s.cats[1].cat, 'Оренда житла');
  assert.strictEqual(JSON.stringify([s.cats[1].n, s.cats[1].diff, s.cats[1].days]), JSON.stringify([3, 1500, -26]));
  const rent = s.rules.find(r => r.name === 'Оренда');
  assert.strictEqual(rent.advice, 'сума ≈ 10 500 ₴ (зараз 10 000 ₴); день ≈ 2 (зараз 28)');
  assert.strictEqual(s.rules.find(r => r.name === 'Кіно').advice, '', 'один раз: без поради');
  assert.strictEqual(s.missed, 1);
  // аркуш
  const sh = env.ss.getSheetByName('📏 План і факт');
  assert.ok(sh, 'аркуш є після створення шаблону');
  const rg = env.ss.getSheetByName('Регулярні'), r0 = 5 + rg.getRange('A5:A54').getValues().findIndex(r => !r[0]); rg.getRange(r0, 1, 1, 9).setValues([['Оренда', 'Оренда житла', 10000, 28, 'щомісяця', '', '', '', 'так']]);   // порада лише чинним рядкам (1.0.1)
  c.pfSync_(env.ss, rows, today);
  const v = sh.getRange('A5:J40').getValues(), at = t => v.findIndex(x => x[0] === t);
  assert.ok(at('📅 Місяці (за датою плану)') === 0 && v[1][0] === 'Місяць' && v[2][0] === 'грудень 2026' && v[2][1] === 3 && v[2][9] === 1, JSON.stringify(v.slice(0, 4)));
  const ci = v.findIndex(x => /^🏷 Категорії/.test(x[0])), ri = v.findIndex(x => /^🔁 Правила/.test(x[0]));
  assert.ok(ci > 0 && ri > ci && v[ci + 2][0] === 'Зарплата' && v[ri + 1][9] === 'Порада', JSON.stringify(v[ci + 2]));
  assert.ok(v.some(x => x[0] === 'Оренда' && x[9] === 'сума ≈ 10 500 ₴ (зараз 10 000 ₴); день ≈ 2 (зараз 28)'));
  assert.ok(/^Оновлено .+ виконаних планів з жовтня 2026: 5/.test(sh.getRange('A3').getValue()), sh.getRange('A3').getValue());
  // Telegram
  const jj = env.ss.getSheetByName('Журнал'), D = x => env.Utilities.parseDate(x, 'Europe/Kiev', 'yyyy-MM-dd');
  jj.getRange(5, 1, rows.length, 5).setValues(rows.map(o => [D(o.key), o.b, o.c, o.d, o.e]));
  const txt = c.planFactText_(env.ss, '2026-11');
  assert.ok(/^📏 <b>План і факт: листопад 2026<\/b>/.test(txt) && /Виконано планів: <b>1<\/b> · план 10 000 ₴ · факт 10 500 ₴ \(\+500 ₴, \+5 %\)/.test(txt), txt);
  assert.ok(/• «Оренда» \(Оренда житла\): 10 000 ₴ → 10 500 ₴ \(\+500 ₴\), раніше на 25 дн\./.test(txt) && /Деталі: аркуш «📏 План і факт»/.test(txt), txt);
  assert.strictEqual(c.planFactText_(env.ss, '2026-08'), '', 'нічого: без повідомлення');
  assert.ok(K(c, 'NT').some(x => x.id === 'planfact'));
});

t('ви самі поставили «☑ план виконано» (регулярний, частинами, бюджет): рядок лишається сірим, план не повертається й не дублюється; борг меншає; факт з банку дописується', () => {
  const env = setup(), c = env.ctx, j = env.ss.getSheetByName('Журнал'), reg = env.ss.getSheetByName('Регулярні'), DONE = '☑ план виконано';
  const free = () => 5 + reg.getRange('A5:A60').getValues().findIndex(r => !r[0]), D = x => env.Utilities.parseDate(x, 'Europe/Kiev', 'yyyy-MM-dd');
  const today = day(env, 0), pd = day(env, 9), qd = day(env, 12);
  reg.getRange(free(), 1, 1, 5).setValues([['Оренда', 'Оренда житла', 10000, Number(pd.slice(8)), 'щомісяця']]);
  reg.getRange(free(), 1, 1, 14).setValues([['Навушники', '', 1250, Number(qd.slice(8)), 'щомісяця', '', '', '', 'так', '', 'частинами', 5000, '', 'TECHNOMIX']]);
  reg.getRange(free(), 1, 1, 11).setValues([['Продукти на місяць', 'Продукти', 12400, '', 'щомісяця', '', '', '', 'так', '', 'бюджет на місяць']]);
  c.regPlansSync_(env.ss);
  const J = () => c.readJournal_(env.ss).filter(o => !o.blank);
  const pick = f => J().find(o => o.e === REG && f(o));
  const rent = pick(o => o.d.indexOf('[Регулярний] Оренда:') === 0 && o.key === pd), debt = pick(o => o.d.indexOf('[Регулярний] Навушники:') === 0 && o.key === qd);
  const bud = pick(o => o.d.indexOf('[Бюджет] Продукти на місяць:') === 0 && o.key > today);
  assert.ok(rent && debt && bud, JSON.stringify(J().map(o => [o.key, o.d, o.e])));
  [rent, debt, bud].forEach(o => j.getRange(o.row, 5).setValue(DONE));
  c.regPlansSync_(env.ss);
  c.regPlansSync_(env.ss);
  [rent, debt, bud].forEach(p => {
    const now = J().filter(o => o.d.split(' · ')[0] === p.d);
    assert.strictEqual(JSON.stringify(now.map(o => [o.key, o.b, o.d, o.e])), JSON.stringify([[p.key, p.b, p.d, DONE]]), 'лишився сірим, без дубля: ' + p.d);
  });
  const horizon = c.lastDayOf_(c.addDays_(c.lastDayOf_(today.slice(0, 7)), 1).slice(0, 7)), rules = c.regList_(env.ss);
  const w = c.regWanted_(rules, c.readJournal_(env.ss), today, horizon, c.catTypes_(env.ss)), di = rules.find(x => x.name === 'Навушники').i;
  assert.ok(w.paid.indexOf(rent.d) >= 0 && !w.want.some(x => x.key === rent.d || x.key === debt.d), 'місяць виконано');
  assert.strictEqual(w.state[di].left, 3750, 'частинами: сплачено сумою позначеного плану');
  // старий дубль (так робила версія 0.5.16): прибирається, «☑ план виконано» лишається
  const r1 = J().length + 5;
  j.getRange(r1, 1, 1, 5).setValues([[D(bud.key), bud.b, 'Продукти', bud.d, REG]]);
  c.regPlansSync_(env.ss);
  assert.strictEqual(J().filter(o => o.d === bud.d).map(o => o.e).join(), DONE);
  // факт з банку прийшов: коментар з датою й сумою факту, рядок так само «☑ план виконано»
  const r2 = J().length + 5;
  j.getRange(r2, 1, 1, 5).setValues([[D(pd), 10000, 'Оренда житла', 'орендодавцю', FACT]]);
  c.regPlansSync_(env.ss);
  const got = J().filter(o => o.d.indexOf(rent.d) === 0 && o.e === DONE);
  assert.strictEqual(got.length, 1); assert.strictEqual(got[0].d, c.doneNote_(rent.d, pd, 10000) + ' · ваш ☑', 'версія 0.5.20: пам\'ятає, що «☑» ваш');
  // факт прибрали: знову ваш «☑» (не синій план), бо сплатили ви
  j.getRange(J().find(o => o.d === 'орендодавцю').row, 3).setValue('Інші витрати');
  c.regPlansSync_(env.ss);
  assert.strictEqual(JSON.stringify(J().filter(o => o.d.indexOf(rent.d) === 0).map(o => [o.d, o.e])), JSON.stringify([[rent.d, DONE]]));
  // ви повернули статус плану: знову план
  j.getRange(J().find(o => o.d === debt.d).row, 5).setValue(REG);
  c.regPlansSync_(env.ss);
  assert.strictEqual(J().filter(o => o.d === debt.d).map(o => o.e).join(), REG);
});

t('крок 39 на старій таблиці: M, J, K, AJ, «Дні», колір, список статусів, аркуш «📏 План і факт», рядок на «🔔 Сповіщеннях»; крок зроблено', () => {
  const env = setup(), c = env.ctx, j = env.ss.getSheetByName('Журнал'), nt = env.ss.getSheetByName('🔔 Сповіщення');
  const fs = K(c, 'journalFormulas_()'), oldM = fs.M.replace('IF(E{r}="☑ план виконано",3,', '').replace(/\)$/, '');
  [5, 3004].forEach(r => { j.getRange('M' + r).setFormula(c.rowF_(oldM, r)); j.getRange('AJ' + r).setFormula(c.rowF_(fs.AJ.split(',"<>3",').join(',').split("'Журнал'!$M$5:$M$3004,'Журнал'!$M$5:$M$3004,").join("'Журнал'!$M$5:$M$3004,"), r)); });
  env.ss.deleteSheet(env.ss.getSheetByName('📏 План і факт'));
  const pr = 5 + nt.getRange('G5:G40').getValues().findIndex(x => x[0] === 'planfact');
  nt.getRange(pr, 1, 1, 7).setValues([['', '', '', '', '', '', '']]);
  env.docProps.setProperty('schema_v', '38');
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 39).done(env.ss), false);
  assert.strictEqual(c.schemaTick_(env.ss), true);
  assert.strictEqual(j.getRange('M5').getFormula(), c.rowF_(fs.M, 5)); assert.strictEqual(j.getRange('AJ3004').getFormula(), c.rowF_(fs.AJ, 3004));
  assert.ok(env.ss.getSheetByName('📏 План і факт') && nt.getRange('G5:G40').getValues().some(x => x[0] === 'planfact'));
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 39).done(env.ss), true);
  const rep = JSON.parse(env.docProps.getProperty('schema_last'));
  assert.strictEqual(JSON.stringify(rep.steps.map(s => s.v).filter(v => v <= 39)), '[39]', 'лише крок 39');
});

console.log(n + ' tests passed');
