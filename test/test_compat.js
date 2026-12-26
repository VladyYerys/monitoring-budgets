// Хто який план закриває (0.5.27, блок 3): людина, якій платите за кількома планами, не стає «Назвою в банку» одного з них (B-63); покупка карткою
// не закриває борг людині, а план з назвою з опису важить більше за ближчу суму (B-64); борг банку з «Назвою в банку» закривають лише його операції,
// тож випадковий збіг сум двох планів не пара (B-66); стартові правила «Google», «Apple». Дані вигадані. «Зараз» застигло на 10.03.2027.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock');
const kit = require('./perfkit');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const K = (c, s) => vm.runInContext(s, c);
const eq = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const TZ = 'Europe/Kiev', FACT = '✅ факт', DRAFT = '🏦 чернетка', REG = '🔁 план регулярний', DONE = '☑ план виконано', RED = '↔ Переказ (уточніть)';
const SUBS = 'Підписки', OWE = 'Повернення боргу', PARTS = 'Кредит / розстрочка', SAVE = 'Заощадження';

const base = makeEnv();
base.ss.insertSheet('Аркуш1'); base.ctx.setupTemplate();
const C = base.ctx, TYPES = C.catTypes_(base.ss), RULES = C.readRules_(base.ss);
const row = o => Object.assign({ row: 100, key: '2027-03-16', b: 0, c: '', d: '', e: '', f: '', g: '', i: '', bank: ['', '', '', '', '', ''], acct: '', blank: false, ajKey: '' }, o);
const plan = (r, name, key, b, c, o) => row(Object.assign({ row: r, key: key, b: b, c: c, d: '[Регулярний] ' + name + ': ' + key.slice(5, 7) + '.' + key.slice(0, 4), e: REG, ajKey: '2027-03-07' }, o || {}));
/** Операція з банку вже в журналі: [рядок, дата, сума, категорія, коментар, опис банку, MCC]. */
const fact = (r, key, b, c, d, desc, mcc) => row({ row: r, key: key, b: b, c: c, d: d, e: FACT, bank: ['old' + r, desc, -b, mcc || 4829, '', ''] });
const run = (items, journal, extra) => C.planImport_(Object.assign({ items: items, journal: journal, logged: new Set(), rules: RULES, dateOf: it => it.key || '2027-03-16',
  timeOf: () => '', acc: { name: 'Mono Чорна *4321', kind: 'основна картка', who: '' }, types: TYPES, autoFact: true }, extra || {}));
const op = (id, amount, o) => Object.assign({ id: id, time: 1, amount: Math.round(amount * 100), description: 'Переказ на картку', mcc: 4829, comment: '' }, o || {});
const to = (id, amount, who, o) => op(id, amount, Object.assign({ description: who }, o || {}));   // переказ людині: Mono пише її ім'я в описі
const shop = (id, amount, name, mcc, o) => op(id, amount, Object.assign({ description: name, mcc: mcc }, o || {}));   // покупка карткою
const closed = p => p.closes.map(x => x.row);

t('B-63: людині, якій уже платили за інший план, «Назва в банку» не запам\'ятовується; план однаково закривається за сумою', () => {
  const cloud = () => plan(60, 'Хмарне сховище', '2027-03-18', 340, SUBS);
  // чистий випадок: перший переказ цій людині, та сама сума біля дати: запам'ятовуємо, як і раніше
  let regs = { 'Хмарне сховище': { bank: '' } };
  let p = run([to('a1', -340, 'Олена К.')], [cloud()], { regs: regs });
  eq(closed(p), [60]); eq(p.learn, [{ name: 'Хмарне сховище', bank: 'Олена К.' }]); eq(p.shared, []);
  // їй же раніше платили за «Крісло тест» (тег іншого плану): не запам'ятовуємо
  const chair = fact(70, '2027-02-27', 1900, PARTS, '[Регулярний] Крісло тест: 02.2027 · Олена К. · «за крісло»', 'Олена К.');
  regs = { 'Хмарне сховище': { bank: '' }, 'Крісло тест': { bank: '', debt: true, kind: 'частинами' } };
  p = run([to('a2', -340, 'Олена К.')], [cloud(), chair], { regs: regs });
  eq(closed(p), [60], 'план закрито за сумою'); eq(p.learn, []); eq(p.shared, [{ name: 'Хмарне сховище', bank: 'Олена К.' }]); assert.strictEqual(regs['Хмарне сховище'].bank, '');
  // один факт іншої категорії без тегу: теж ні (для запам'ятовування досить одного)
  p = run([to('a3', -340, 'Олена К.')], [cloud(), fact(71, '2027-02-20', 870, OWE, 'Олена К. · «борг»', 'Олена К.')], { regs: { 'Хмарне сховище': { bank: '' } } });
  eq(p.learn, []);
  // та сама людина вже є «Назвою в банку» іншого правила й нічого «без назви» їй не платили: запам'ятовуємо й тут (обидва плани її знають, виграє ближча сума)
  p = run([to('a4', -340, 'Олена К.')], [cloud()], { regs: { 'Хмарне сховище': { bank: '' }, 'Онлайн-курс': { bank: 'Олена Коваленко' } } });
  eq(closed(p), [60]); eq(p.learn.length, 1);
  // тег правила, якого вже немає на «Регулярних» (перейменували, видалили): не заважає
  p = run([to('a6', -340, 'Олена К.')], [cloud(), chair], { regs: { 'Хмарне сховище': { bank: '' } } });
  eq(p.learn.length, 1, 'старий тег без чинного правила');
  // комісія за переказ їй і надходження від неї не рахуються
  p = run([to('a5', -340, 'Олена К.')], [cloud(), fact(72, '2027-02-27', 30, 'Комісії й відсотки банку', 'Комісія · Олена К.', 'Комісія · Олена К.'),
    row({ row: 73, key: '2027-02-10', b: 600, c: 'Інші надходження', d: 'Вiд: Олена К. · надходження', e: FACT, bank: ['in1', 'Вiд: Олена К.', 600, 4829, '', ''] })],
    { regs: { 'Хмарне сховище': { bank: '' } } });
  eq(p.learn.length, 1, 'комісія й надходження: не «інший план»');
  eq(C.payeeUses_([chair], '', 'Олена К.', -1), { names: { 'Крісло тест': 1 }, cats: {} });
  eq(C.payeeUses_([chair], '', 'Переказ на картку', -1), { names: {}, cats: {} }, 'загальний опис: нікого');
});

t('B-63: відомий отримувач, якому платите за кількома планами: план за сумою ±10 % чи назвою в коментарі, не «за будь-якої суми»; більше ніж удвічі: не цей план', () => {
  const regs = () => ({ 'Хмарне сховище': { bank: 'Олена К.' }, 'Крісло тест': { bank: '', debt: true, kind: 'частинами' } });
  const cloud = plan(60, 'Хмарне сховище', '2027-04-08', 340, SUBS, { ajKey: '2027-04-07' }), chair = plan(61, 'Крісло тест', '2027-03-28', 1900, PARTS);
  const before = fact(70, '2027-02-27', 1900, PARTS, '[Регулярний] Крісло тест: 02.2027 · Олена К. · «за крісло»', 'Олена К.');
  // головний випадок: 1 900 Олені 28.03. Раніше: «Хмарне сховище» (відомий отримувач, будь-яка сума, раніше в місяці плану). Тепер: «Крісло тест»
  let p = run([to('b1', -1900, 'Олена К.', { key: '2027-03-28', comment: 'за крісло' })], [cloud, chair, before], { regs: regs() });
  eq(closed(p), [61]); eq([p.drafts[0].c, p.drafts[0].b], [PARTS, 1900]); assert.ok(p.drafts[0].d.indexOf('[Регулярний] Крісло тест: 03.2027 · ') === 0, p.drafts[0].d);
  // і без історії (людину щойно запам'ятали): сума понад удвічі більша за план не його
  p = run([to('b2', -1900, 'Олена К.', { key: '2027-04-06' })], [cloud], { regs: regs() });
  eq(closed(p), [], '1 900 при плані 340: не цей план'); eq(p.drafts[0].c, RED); assert.ok(p.drafts[0].d.indexOf('💡') < 0, p.drafts[0].d);
  // один план на людину: +60 % лишається «за будь-якої суми», як і раніше
  p = run([to('b3', -544, 'Олена К.', { key: '2027-04-06' })], [cloud], { regs: regs() });
  eq(closed(p), [60]); assert.ok(/план 340 ₴, \+204 ₴/.test(p.planDone[0]), p.planDone[0]);
  // тій самій людині платили й за інше: +60 % уже не закриває, ±10 % і назва плану в коментарі закривають
  p = run([to('b4', -544, 'Олена К.', { key: '2027-04-06' })], [cloud, before], { regs: regs() });
  eq(closed(p), [], 'платите їй за кількома планами: лише сума чи коментар');
  p = run([to('b5', -360, 'Олена К.', { key: '2027-04-06' })], [cloud, before], { regs: regs() });
  eq(closed(p), [60], '+6 %: сума підходить');
  p = run([to('b6', -544, 'Олена К.', { key: '2027-04-06', comment: 'хмарне сховище за два місяці' })], [cloud, before], { regs: regs() });
  eq(closed(p), [60], 'план названо в коментарі');
  // менша сума (частина) людині з кількома планами: теж лише з назвою в коментарі
  p = run([to('b7', -120, 'Олена К.', { key: '2027-04-06' })], [cloud, before], { regs: regs() });
  eq([p.stats.partial, closed(p).length], [0, 0]);
  assert.ok(C.payeeShared_({ names: { 'Крісло тест': 2 }, cats: {} }, null, 'Хмарне сховище', SUBS, 'Олена К.') && !C.payeeShared_({ names: { 'Хмарне сховище': 3 }, cats: { [SUBS]: 4 } }, null, 'Хмарне сховище', SUBS, 'Олена К.'));
  assert.ok(!C.payeeShared_({ names: {}, cats: { 'Дім і побут': 1 } }, null, 'Хмарне сховище', SUBS, 'Олена К.') && C.payeeShared_({ names: {}, cats: { 'Дім і побут': 1 } }, null, 'Хмарне сховище', SUBS, 'Олена К.', 1),
    'один факт іншої категорії: ще «за будь-якої суми», але вже не запам\'ятовуємо');
  assert.ok(!C.payeeShared_({ names: { 'Онлайн-курс': 2 }, cats: {} }, { 'Онлайн-курс': { bank: 'Олена Коваленко' } }, 'Хмарне сховище', SUBS, 'Олена К.'), 'інше правило теж знає цю людину: не заважає');
  assert.ok(!C.payeeShared_({ names: { 'Стара назва': 2 }, cats: {} }, { 'Хмарне сховище': { bank: 'Олена К.' } }, 'Хмарне сховище', SUBS, 'Олена К.'), 'тег правила, якого вже немає');
  // відомий отримувач, а сума зовсім інша й дорівнює плану без «Назви в банку» поруч: це той план, а не «частина» першого; план названо в коментарі: він
  const rent = plan(62, 'Оренда тест', '2027-03-20', 9400, 'Оренда житла'), fund = plan(63, 'Внесок у фонд', '2027-03-17', 1300, 'Благодійність');
  const rg = () => ({ 'Оренда тест': { bank: 'Олена К.' }, 'Внесок у фонд': { bank: '' } });
  p = run([to('b8', -1300, 'Олена К.')], [rent, fund], { regs: rg() });
  eq([closed(p), p.stats.partial], [[63], 0]);
  p = run([to('b9', -1300, 'Олена К.', { comment: 'частина за оренду' })], [rent, fund], { regs: rg() });
  eq([closed(p), p.stats.partial, p.drafts[0].c], [[], 1, 'Оренда житла'], 'коментар називає оренду: частина оренди');
  p = run([to('b10', -1300, 'Олена К.')], [rent], { regs: rg() });
  eq(p.stats.partial, 1, 'іншого плану на цю суму немає: частина, як і раніше');
});

t('B-64: покупка карткою не закриває борг людині й ваш борг банку; план з назвою з опису важить більше за ближчу суму', () => {
  const regs = () => ({ 'CLOUDTEST': { bank: '' }, 'Хмарне сховище': { bank: '' }, 'Олені за курс': { bank: '', debt: true, kind: 'позика: я винен' },
    'Крісло тест': { bank: '', debt: true, kind: 'частинами' } });
  const cloud = plan(60, 'CLOUDTEST', '2027-03-17', 440, SUBS), debt = plan(61, 'Олені за курс', '2027-03-19', 400, OWE), store = plan(62, 'Хмарне сховище', '2027-03-17', 405, SUBS);
  // «CLOUDTEST» 405 ₴ без правила: раніше закрив би борг людині 400 ₴ (сума ближча), тепер план «CLOUDTEST» 440 ₴
  let p = run([shop('c1', -405, 'CLOUDTEST', 7372)], [cloud, debt], { regs: regs() });
  eq(closed(p), [60]); eq([p.drafts[0].c, p.drafts[0].e], [SUBS, FACT]);
  // плану з такою назвою немає: борг людині покупка однаково не закриває, і підказки на нього немає
  p = run([shop('c2', -400, 'CLOUDTEST', 7372)], [debt], { regs: regs() });
  eq(closed(p), []); eq(p.drafts[0].c, ''); assert.ok(p.drafts[0].d.indexOf('💡') < 0, p.drafts[0].d);
  // переказ людині на ту саму суму його закриває
  p = run([to('c3', -400, 'Олена К.')], [debt], { regs: regs() });
  eq(closed(p), [61]);
  // два плани однієї категорії: за сумою точніший «Хмарне сховище», але опис каже «CLOUDTEST»
  p = run([shop('c4', -405, 'CLOUDTEST', 7372)], [store, cloud], { regs: regs() });
  eq(closed(p), [60], 'назва з опису важить більше за ближчу суму');
  p = run([shop('c5', -405, 'HOMEMAX', 7372)], [store, cloud], { regs: regs() });
  eq(closed(p), [62], 'опис нікого не називає: за сумою');
  // у переказі опис це людина: «Олена» в назві плану не перемагає точну суму іншого плану
  const hers = plan(63, 'Олені за курс', '2027-03-18', 1700, OWE), chair = plan(64, 'Крісло тест', '2027-03-15', 1640, PARTS);
  p = run([to('c6', -1640, 'Олена К.')], [hers, chair], { regs: regs() });
  eq(closed(p), [64]);
  // ваш рядок боргу банку без «Назви в банку»: покупка карткою на ту саму суму не закриває, переказ закриває
  p = run([shop('c7', -1640, 'HOMEMAX', 7372)], [chair], { regs: regs() });
  eq(closed(p), []); assert.ok(p.drafts[0].d.indexOf('💡') < 0, p.drafts[0].d);
  p = run([op('c8', -1640)], [chair], { regs: regs() });
  eq(closed(p), [64]);
  // покупка з категорією з вашого правила: ви самі сказали, що це; обмеження не діє
  const rules = RULES.concat(C.parseRules_([['так', 'homemax', 'опис банку', 'списання', OWE, '', '']]));
  p = run([shop('c9', -400, 'HOMEMAX', 7372)], [debt], { regs: regs(), rules: rules });
  eq(closed(p), [61]);
  // план боргу, якому ви самі поставили «✅ факт»: покупка карткою на ту саму суму його теж не забирає, переказ забирає
  const mine = plan(66, 'Олені за курс', '2027-03-19', 400, OWE, { e: FACT });
  p = run([shop('c10', -400, 'HOMEMAX', 7372)], [mine], { regs: regs() });
  eq([closed(p), p.drafts[0].c], [[], '']);
  p = run([to('c11', -400, 'Олена К.')], [mine], { regs: regs() });
  eq(closed(p), [66]);
});

t('B-66: борг банку з «Назвою в банку» закривають лише його операції: ні сам, ні в парі; пара без отримувача й слів з коментаря лише з планів поруч', () => {
  const regs = () => ({ 'MEBLIMAX': { bank: 'MEBLIMAX', debt: true, kind: 'частинами' }, 'TECHNOMIX': { bank: 'TECHNOMIX', debt: true, kind: 'частинами' },
    'Мамі на ліки': { bank: '', debt: true, kind: 'позика: я винен' }, 'Внесок у фонд': { bank: '', debt: true, kind: 'позика: я винен' } });
  const a = plan(60, 'MEBLIMAX', '2027-04-15', 61.4, PARTS, { ajKey: '2027-03-07' }), b = plan(61, 'TECHNOMIX', '2027-04-15', 70.2, PARTS, { ajKey: '2027-03-07' });
  // списання 131,60 ₴ = два плани частинами за 30 днів до їхньої дати: раніше «один переказ на два плани», тепер ні
  let p = run([op('d1', -131.6, { description: 'Списання відсотків тест' })], [a, b], { regs: regs() });
  eq(closed(p), []); assert.ok(p.drafts.every(x => x.d.indexOf('разом з') < 0));
  // та сама сума в день планів: теж ні (це не «Погашення MEBLIMAX»)
  p = run([op('d2', -61.4, { key: '2027-04-15' })], [a], { regs: regs() });
  eq(closed(p), [], 'переказ на суму платежу частинами: не його операція'); assert.ok(p.drafts[0].d.indexOf('💡') < 0, p.drafts[0].d);
  // його власна операція закриває, як і раніше
  const debts = [{ row: 20, name: 'MEBLIMAX', bank: 'MEBLIMAX', dir: 'я винен', kind: 'частинами', monthly: 61.4, left: 245.6, closed: '', cat: PARTS, who: '', total: 307, from: '2027-01-15' }];
  p = run([op('d3', -61.4, { key: '2027-04-15', description: 'Погашення MEBLIMAX' })], [a], { regs: regs(), debts: debts, today: '2027-04-15' });
  eq(closed(p), [60]);
  // переказ 2 640 = борг 1 700 + борг 940: обидва поруч, пара; з боргом банку 940,40 замість другого: вже ні
  const m = plan(62, 'Мамі на ліки', '2027-03-18', 1700, OWE), f = plan(63, 'Внесок у фонд', '2027-03-18', 940, OWE), t2 = plan(64, 'TECHNOMIX', '2027-03-18', 940.4, PARTS);
  p = run([to('d4', -2640, 'Олена К.')], [m, t2, f], { regs: regs() });
  eq(closed(p), [62, 63]);
  p = run([to('d5', -2640, 'Олена К.')], [m, t2], { regs: regs() });
  eq(closed(p), [], 'борг банку в пару не йде');
  // рядок банку з отримувачем-людиною (розстрочка в приватної особи): переказ саме їй закриває
  const priv = plan(65, 'Крісло тест', '2027-03-18', 1640, PARTS);
  p = run([to('d6', -1640, 'Ігор Тестенко')], [priv], { regs: { 'Крісло тест': { bank: 'Ігор Тестенко', debt: true, kind: 'розстрочка' } } });
  eq(closed(p), [65]);
  p = run([to('d7', -1640, 'Олена К.')], [priv], { regs: { 'Крісло тест': { bank: 'Ігор Тестенко', debt: true, kind: 'розстрочка' } } });
  eq(closed(p), [], 'іншій людині: ні');
});

t('накопичення: банка, депозит, своя картка й переказ без імені закривають план; покупка карткою ні; переказ названій людині: лише підказка', () => {
  const regs = () => ({ 'Відпустка': { bank: '' } }), save = plan(60, 'Відпустка', '2027-03-17', 2100, SAVE);
  let p = run([op('s1', -2100)], [save], { regs: regs() });
  eq(closed(p), [60], '«Переказ на картку» без імені: як і раніше');
  p = run([shop('s2', -2100, 'HOMEMAX', 7372)], [save], { regs: regs() });
  eq(closed(p), [], 'покупка карткою: не накопичення'); assert.ok(p.drafts[0].d.indexOf('💡') < 0, p.drafts[0].d);
  p = run([to('s3', -2100, 'Ігор Тестенко')], [save], { regs: regs() });
  eq(closed(p), []); assert.ok(/💡 схоже на план «Відпустка» 17\.03 \(2 100 ₴\): оберіть категорію «Заощадження»/.test(p.drafts[0].d), p.drafts[0].d);
  p = run([to('s4', -2100, 'Ігор Тестенко')], [save], { regs: { 'Відпустка': { bank: 'Ігор Тестенко' } } });
  eq(closed(p), [60], 'ця людина й є «Назвою в банку» плану');
  p = run([op('s5', -2100, { description: 'Поповнення «На відпустку 🌴»' })], [save], { regs: regs(), jarsSaved: ['на відпустку'] });
  eq(closed(p), [60], 'своя банка');
  eq([C.planFit_(null, 'Витрати', { transfer: false }, false), C.planFit_({ bank: 'X', debt: true, kind: 'частинами' }, 'Борги', { transfer: true }, false),
    C.planFit_({ bank: 'X', debt: true, kind: 'частинами' }, 'Борги', {}, false), C.planFit_({ bank: '', debt: true, kind: 'кредит' }, 'Борги', { transfer: false }, false),
    C.planFit_({ bank: '', debt: true, kind: 'кредит' }, 'Борги', { transfer: false, cat: PARTS }, false)], ['ok', '', '', '', 'ok']);
});

t('B-64: стартові правила: «Google» і «Apple» (запасні) й MCC 5818: «Підписки»; правило з MCC важливіше за запасне слово', () => {
  const cat = (d, mcc) => C.categorize_({ description: d, mcc: mcc }, -100, RULES, { kind: 'основна картка' }, false).cat;
  eq([cat('Google', 4816), cat('Google', 7372), cat('Apple', 5818), cat('GOOGLE *CLOUDTEST', 5734), cat('Digital тест', 5818)], [SUBS, SUBS, SUBS, 'Техніка', SUBS]);
  eq(cat('Pineapple тест', 5812), 'Кафе й ресторани', 'запасне слово не перебиває MCC');
  eq(C.categorize_({ description: 'Google', mcc: 4829 }, 100, RULES, { kind: 'основна картка' }, false).cat, RED, 'надходження: правило лише для списань');
  // наявна таблиця: правила дописуються у вільні рядки один раз
  const env = makeEnv(); env.ss.insertSheet('Аркуш1'); env.ctx.setupTemplate();
  const sh = env.ss.getSheetByName('Правила'), v = () => sh.getRange('A5:E204').getValues().filter(r => r[1]);
  const mine = v().filter(r => !(/^google/.test(r[1]) || String(r[1]) === '5818'));
  sh.getRange('A5:G204').clearContent(); sh.getRange(5, 1, mine.length, 5).setValues(mine);
  eq(env.ctx.rulesUpgrade54_(env.ss), [SUBS, SUBS]); eq(env.ctx.rulesUpgrade54_(env.ss), [], 'удруге нічого');
  eq(v().slice(-2).map(r => [r[0], r[1], r[2], r[3], r[4]]), [['запасне', 'google, apple', 'опис банку', 'списання', SUBS], ['так', '5818', 'MCC', 'списання', SUBS]]);
});

/* ---------- у таблиці: синхронізація планів ---------- */

function setup() {
  const env = makeEnv();
  kit.freeze(env, kit.T0);
  env.ss.insertSheet('Аркуш1'); env.ctx.setupTemplate();
  env.ss.getSheetByName('Регулярні').getRange('A5:V54').clearContent();
  return env;
}
const D = (env, k) => env.Utilities.parseDate(k, TZ, 'yyyy-MM-dd'), reg = env => env.ss.getSheetByName('Регулярні'), jr = env => env.ss.getSheetByName('Журнал');
const put = (env, x) => { const i = reg(env).getRange('A5:A54').getValues().findIndex(r => !r[0]);
  reg(env).getRange(5 + i, 1, 1, 16).setValues([[x.name, x.cat, x.amt, x.day, 'щомісяця', x.from ? D(env, x.from) : '', '', '', 'так', '', x.kind || '', x.total || '', '', x.bank || '', '', '']]); };
/** Рядки журналу з банку: [дата, сума, категорія, коментар, статус, опис банку, MCC]. */
function journal(env, rows) {
  const at = env.ctx.readJournal_(env.ss).find(o => o.blank).row;
  jr(env).getRange(at, 1, rows.length, 5).setValues(rows.map(r => [D(env, r[0]), r[1], r[2], r[3], r[4]]));
  rows.forEach((r, i) => { if (r[5]) jr(env).getRange(at + i, 25, 1, 4).setValues([['x' + at + i, r[5], -r[1], r[6] || 4829]]); });
  kit.recalc(env);
}
const sync = env => { env.ctx.regPlansSync_(env.ss); kit.recalc(env); };
const J = env => env.ctx.readJournal_(env.ss).filter(o => !o.blank);
const R = (env, name) => { const v = reg(env).getRange('A5:U54').getValues().find(r => String(r[0]) === name); return { state: v[9], bank: v[13] }; };

t('B-63 у таблиці: факт тієї ж категорії закриває план, але людину, якій платите й за інше, у «Назву в банку» не записуємо', () => {
  const env = setup();
  put(env, { name: 'Хмарне сховище', cat: SUBS, amt: 340, day: 9 });
  journal(env, [['2027-03-09', 340, SUBS, 'Олена К. · «підписка»', FACT, 'Олена К.']]);
  sync(env);
  eq([R(env, 'Хмарне сховище').bank, /✓ цього місяця сплачено/.test(R(env, 'Хмарне сховище').state)], ['Олена К.', true], 'одна людина на один план: запам\'ятали, як і раніше');
  const two = setup();
  put(two, { name: 'Хмарне сховище', cat: SUBS, amt: 340, day: 9 });
  put(two, { name: 'Крісло тест', cat: PARTS, amt: 1900, day: 27, from: '2027-01-27', kind: 'частинами', total: 7600 });
  journal(two, [['2027-03-09', 340, SUBS, 'Олена К. · «підписка»', FACT, 'Олена К.'], ['2027-02-27', 1900, PARTS, '[Регулярний] Крісло тест: 02.2027 · Олена К. · «за крісло»', FACT, 'Олена К.']]);
  sync(two);
  eq([R(two, 'Хмарне сховище').bank, /✓ цього місяця сплачено/.test(R(two, 'Хмарне сховище').state)], ['', true], 'їй платите й за крісло: не запам\'ятовуємо');
});

t('B-64 у таблиці: факт «CLOUDTEST» закриває план «CLOUDTEST», а не сусідній план тієї ж категорії з ближчою сумою', () => {
  const env = setup();
  put(env, { name: 'Хмарне сховище', cat: SUBS, amt: 405, day: 11 });       // стоїть вище: раніше взяв би факт собі (сума та сама)
  put(env, { name: 'CLOUDTEST', cat: SUBS, amt: 440, day: 11 });
  journal(env, [['2027-03-10', 405, SUBS, 'CLOUDTEST', FACT, 'CLOUDTEST', 7372]]);
  sync(env);
  eq([/✓ цього місяця сплачено/.test(R(env, 'CLOUDTEST').state), /✓ цього місяця сплачено/.test(R(env, 'Хмарне сховище').state)], [true, false]);
  // переказ з таким самим текстом в описі (MCC 4829) цього не стосується: там опис це людина
  const tr = setup();
  put(tr, { name: 'Хмарне сховище', cat: SUBS, amt: 405, day: 11 }); put(tr, { name: 'CLOUDTEST', cat: SUBS, amt: 440, day: 11 });
  journal(tr, [['2027-03-10', 405, SUBS, 'CLOUDTEST', FACT, 'CLOUDTEST', 4829]]);
  sync(tr);
  eq(/✓ цього місяця сплачено/.test(R(tr, 'Хмарне сховище').state), true);
});

t('B-66 у таблиці: борг банку з «Назвою в банку»: операція з банку без тегу закриває місяць лише тією самою сумою, не «±25 %»; ваш запис вручну: як і раніше', () => {
  const mk = (amt, bank) => { const env = setup();
    put(env, { name: 'TECHNOMIX', cat: PARTS, amt: 900, day: 11, from: '2027-01-11', kind: 'частинами', total: 5400, bank: 'TECHNOMIX' });
    journal(env, [['2027-03-10', amt, PARTS, bank ? 'Погашення тест' : 'платіж за техніку', FACT, bank ? 'Погашення тест' : '']]);
    sync(env); return /✓ цього місяця сплачено/.test(R(env, 'TECHNOMIX').state); };
  eq([mk(1040, true), mk(900, true), mk(1040, false)], [false, true, true]);
  // ваш рядок боргу без «Назви в банку»: «±25 %» лишається
  const env = setup();
  put(env, { name: 'Крісло тест', cat: PARTS, amt: 900, day: 11, from: '2027-01-11', kind: 'частинами', total: 5400 });
  journal(env, [['2027-03-10', 1040, PARTS, 'Олена К.', FACT, 'Олена К.']]); sync(env);
  eq(/✓ цього місяця сплачено/.test(R(env, 'Крісло тест').state), true);
});

console.log(n + ' tests passed');
