// Категорії й підказки імпорту (0.5.29, блок 5). B-57: «Видача готівки <магазин>» це готівка, а не покупка. B-52: відомий отримувач дає категорію й тоді,
// коли план місяця вже закрито. B-53: точна сума плану в іншій категорії: підказка. B-49: підказки «схоже на план» і «зазвичай» лише там, де вони мають зміст.
// B-74: операція з назвою магазину не закриває за «±25 %» план іншого отримувача. Дані вигадані. «Зараз» застигло на 24.03.2027.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock');
const kit = require('./perfkit');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const K = (c, s) => vm.runInContext(s, c);
const eq = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const TZ = 'Europe/Kiev', FACT = '✅ факт', DRAFT = '🏦 чернетка', REG = '🔁 план регулярний', DONE = '☑ план виконано';
const NOW = Date.parse('2027-03-24T10:00:00+02:00'), TODAY = '2027-03-24';

function setup() {
  const env = makeEnv();
  kit.freeze(env, NOW);
  env.ss.insertSheet('Аркуш1');
  env.ctx.setupTemplate();
  return env;
}
const base = setup(), C = base.ctx, TYPES = C.catTypes_(base.ss), RULES = C.readRules_(base.ss);
const MAIN = { name: 'Mono Чорна *4321', kind: 'основна картка', who: '' };
const cat = (rules, it) => C.categorize_(Object.assign({ id: 'x', mcc: 0, comment: '' }, it), it.amount / 100, rules, MAIN).cat;

t('B-57: «Видача готівки <магазин>» це «Вивід готівки», хоч правило з назвою магазину стоїть вище (таблиця, оновлена зі старої версії); покупка в магазині й далі «Продукти»; ваше правило про видачу виграє', () => {
  const shop = { row: 5, active: 'так', text: 'їжа тест, маркет тест', where: 'опис банку', dir: 'списання', category: 'Продукти', hole: '', terms: ['їжа тест', 'маркет тест'] };
  const cash = RULES.find(r => r.category === 'Вивід готівки' && r.where !== 'MCC');
  assert.ok(cash && /видача готівки/.test(cash.text));
  const old = [shop].concat(RULES.filter(r => r !== cash), [cash]);                 // як у старій таблиці: магазини вище, готівка дописана наприкінці
  eq([cat(old, { description: 'Видача готівки Маркет тест', amount: -45000, mcc: 5411 }), cat(old, { description: 'Маркет тест', amount: -45000, mcc: 5411 }),
    cat(old, { description: 'Зняття готівки Їжа тест', amount: -20000, mcc: 5411 }), cat(old, { description: 'Маркет тест видача готівки', amount: -100, mcc: 5411 })],
  ['Вивід готівки', 'Продукти', 'Вивід готівки', 'Продукти'], 'лише коли опис починається з видачі готівки');
  // ваше правило саме про таку видачу (стоїть вище): воно
  const mine = { row: 4, active: 'так', text: 'видача готівки маркет тест', where: 'опис банку', dir: 'списання', category: 'Продукти', hole: '', terms: ['видача готівки маркет тест'] };
  eq(cat([mine].concat(old), { description: 'Видача готівки Маркет тест', amount: -45000, mcc: 5411 }), 'Продукти');
  // правило вимкнено: як і досі, за назвою магазину
  eq(cat(old.map(r => (r === cash ? Object.assign({}, r, { active: 'ні' }) : r)), { description: 'Видача готівки Маркет тест', amount: -45000, mcc: 5411 }), 'Продукти');
});

const row = o => Object.assign({ row: 100, key: TODAY, b: 0, c: '', d: '', e: '', bank: ['', '', '', '', '', ''], acct: '', blank: false, ajKey: '' }, o);
const ctx = (items, journal, o) => Object.assign({ items: items, journal: journal, logged: new Set(), rules: RULES, dateOf: it => it._key, timeOf: it => it._key.slice(8) + '.' + it._key.slice(5, 7) + '.' + it._key.slice(0, 4) + ' 10:00',
  acc: MAIN, types: TYPES, autoFact: true, today: TODAY }, o || {});
const item = (id, key, uah, desc, o) => Object.assign({ id: id, _key: key, time: Math.floor(Date.parse(key + 'T10:00:00+02:00') / 1000), amount: Math.round(uah * 100), description: desc, mcc: 8398 }, o || {});

t('B-52: отримувач записаний «Назвою в банку» правила, а план місяця вже закрито: операція бере категорію правила й стає фактом; інший напрям, борг, «усі платежі», дві категорії: ні', () => {
  const regs = () => ({ 'Внесок у фонд': { bank: 'FONDTEST', cat: 'Благодійність' }, 'ЗП тест': { bank: 'ФОП КОВАЛЕНКО ОЛЕНА', cat: 'Зарплата' },
    'Навушники': { bank: 'TECHNOMIX', debt: true, kind: 'частинами' }, 'Комуналка тест': { bank: '', any: true } });
  const done = row({ row: 60, key: '2027-03-05', b: 1100, c: 'Благодійність', d: '[Регулярний] Внесок у фонд: 03.2027 · ✓ факт 05.03.2027 · 1 100 ₴', e: DONE });
  let p = C.planImport_(ctx([item('f1', '2027-03-20', -640, 'FONDTEST')], [done], { regs: regs() }));
  eq([p.drafts[0].c, p.drafts[0].e, p.drafts[0].d, p.stats.byPayee], ['Благодійність', FACT, 'FONDTEST', 1]);
  assert.ok(/отримувач з «Регулярні»: Внесок у фонд/.test(p.drafts[0].log[8]), p.drafts[0].log[8]);
  // без «Регулярних» (старий виклик) чи з іншим отримувачем: як і досі, без категорії
  eq([C.planImport_(ctx([item('f1', '2027-03-20', -640, 'FONDTEST')], [done])).drafts[0].c, C.planImport_(ctx([item('f2', '2027-03-20', -640, 'INSHYI FOND')], [done], { regs: regs() })).drafts[0].c], ['', '']);
  // надходження від роботодавця між зарплатами: «Зарплата»; повернення від фонду (надходження) категорії витрат не бере
  const pay = () => [item('f3', '2027-03-20', 4100, 'Від: ФОП КОВАЛЕНКО ОЛЕНА', { mcc: 4829, counterName: 'ФОП КОВАЛЕНКО ОЛЕНА' }), item('f4', '2027-03-20', 640, 'FONDTEST')];
  eq(C.planImport_(ctx(pay(), [], { regs: regs() })).drafts.map(d => d.c), ['Зарплата', '']);
  eq(C.planImport_(ctx(pay(), [])).drafts.map(d => d.c), ['↔ Переказ (уточніть)', ''], 'без «Регулярних»: червоний переказ');
  // чиста функція: борг і «усі платежі категорії» категорії не дають; отримувач у двох правилах різних категорій: не вгадуємо
  eq([C.regPayeeCat_(regs(), TYPES, '', 'TECHNOMIX', -910), C.regPayeeCat_(regs(), TYPES, '', 'Газ тест', -910)], [null, null]);
  const two = Object.assign(regs(), { 'Збір на ліки': { bank: 'FONDTEST', cat: 'Здоров\'я й аптека' } });
  eq([C.regPayeeCat_(two, TYPES, '', 'FONDTEST', -640), C.regPayeeCat_(Object.assign(regs(), { 'Ще внесок': { bank: 'FONDTEST', cat: 'Благодійність' } }), TYPES, '', 'FONDTEST', -640).cat], [null, 'Благодійність']);
});

/* ---------- B-49: підказки ---------- */
const plan = (r, name, key, b, c, o) => row(Object.assign({ row: r, key: key, b: b, c: c, d: '[Регулярний] ' + name + ': ' + key.slice(5, 7) + '.' + key.slice(0, 4), e: REG }, o || {}));
const fact = (r, key, b, c, desc, o) => row(Object.assign({ row: r, key: key, b: b, c: c, d: desc, e: FACT, bank: ['j' + r, desc, -b, 4829, '', ''] }, o || {}));
const pick = (journal, op, regs) => C.pickPlan_(journal, {}, Object.assign({ amt: 0, key: TODAY, cat: '', own: false, desc: '', who: '', comment: '', only: null, transfer: true, named: true, save: false, uses: null }, op),
  regs || null, TYPES, {});

t('B-49 імпорт: «💡 схоже на план» лише коли операція могла б цей план закрити: сума ±10 % (було ±25 %), не план чужого отримувача, не план, який досі платили іншій людині', () => {
  const cloud = plan(50, 'Хмарне сховище', '2027-03-26', 140, 'Підписки');
  // 20 % різниці: підказки немає; 6,4 % і раніше в місяці: підказка (сам план так не закриється: «раніше» лише точна сума)
  eq(pick([cloud], { amt: -112, key: '2027-03-24', desc: 'Ігор Тестенко' }), null);
  eq(pick([cloud], { amt: -149, key: '2027-03-10', desc: 'Ігор Тестенко' }).kind, 'hint');
  // план знає свого отримувача, а це інший названий: ні
  eq(pick([cloud], { amt: -149, key: '2027-03-10', desc: 'Ігор Тестенко' }, { 'Хмарне сховище': { bank: 'CLOUDTEST' } }), null);
  // позика людині «Крісло тест»: досі її платили Олені К. (операція з тегом плану в журналі). Переказ іншому ФОП на схожу суму: не підказка; Олені: закриває
  const chair = plan(51, 'Крісло тест', '2027-03-28', 1950, 'Повернення боргу');
  const paid = fact(52, '2027-02-27', 1950, 'Повернення боргу', '[Регулярний] Крісло тест: 02.2027 · Олена К.', { bank: ['j52', 'Олена К.', -1950, 4829, '', ''] });
  const regs = { 'Крісло тест': { bank: '', debt: true, kind: 'позика: я винен' } };
  eq(pick([chair, paid], { amt: -1800, key: '2027-03-10', desc: 'ФОП ТЕСТЕНКО ІГОР' }, regs), null, 'іншому отримувачу');
  eq(pick([chair], { amt: -1800, key: '2027-03-10', desc: 'ФОП ТЕСТЕНКО ІГОР' }, regs).kind, 'hint', 'історії оплат ще немає: підказка лишається');
  eq(pick([chair, paid], { amt: -1800, key: '2027-03-10', desc: 'Олена К.' }, regs).kind, 'hint', 'тій самій людині');
  eq(pick([chair, paid], { amt: -1950, key: '2027-03-27', desc: 'Олена К.' }, regs).kind, 'one');
});

const hints = (rules, rows, used) => C.planHints_(rules, rows, TODAY, TYPES, used).map(h => [h.row, h.text.replace(/^схоже, вже сплачено: /, '').slice(0, 60)]);
const rule = o => Object.assign({ i: 0, name: 'Хмарне сховище', cat: 'Підписки', amt: 140, day: 22, per: 'щомісяця', from: '', to: '', who: '', on: true, bank: '', debt: false, budget: false }, o);
const cand = (r, key, b, desc, c, o) => row(Object.assign({ row: r, key: key, b: b, c: c || '', d: desc, e: DRAFT, bank: ['c' + r, desc, -b, 4829, '', ''] }, o || {}));

t('B-49 синхронізація: «схоже, вже сплачено» на плані: сума ±10 %; переказ на свою картку не підказка для плану витрат; покупка карткою не підказка для плану накопичень', () => {
  const cloud = plan(50, 'Хмарне сховище', '2027-03-22', 140, 'Підписки'), util = plan(51, 'Комуналка тест', '2027-03-18', 3000, 'Комуналка'), save = plan(52, 'Відпустка', '2027-03-15', 1350, '🎯 На погашення ліміту');
  const rules = [rule(), rule({ i: 1, name: 'Комуналка тест', cat: 'Комуналка', amt: 3000, day: 18 }), rule({ i: 2, name: 'Відпустка', cat: '🎯 На погашення ліміту', amt: 1350, day: 15 })];
  // 20 % різниці: ні; 6,4 %: так
  eq(hints(rules, [cloud, cand(60, '2027-03-22', 168, 'Переказ на картку', '↔ Переказ (уточніть)')]), []);
  eq(hints(rules, [cloud, cand(60, '2027-03-22', 149, 'Переказ на картку', '↔ Переказ (уточніть)')]).map(h => h[0]), [50]);
  // свій переказ між картками 3 300 (10 % від плану комуналки): не підказка; але для плану накопичень на ту саму суму: так
  eq(hints(rules, [util, cand(61, '2027-03-18', 3300, 'Переказ на картку', 'Переказ між своїми рахунками')]), []);
  eq(hints(rules, [save, cand(62, '2027-03-15', 1350, 'Переказ на картку', 'Переказ між своїми рахунками')]).map(h => h[0]), [52]);
  // внесок у фонд карткою 1 280 (5,2 % від плану накопичень): покупка карткою накопичення не закриває, тож і не підказка
  eq(hints(rules, [save, cand(63, '2027-03-16', 1280, 'FONDTEST', '', { bank: ['c63', 'FONDTEST', -1280, 8398, '', ''] })]), []);
  // план знає свого отримувача: інший названий отримувач не підказка, а свій і з іншою сумою: так
  const named = [rule({ bank: 'CLOUDTEST' })];
  eq(hints(named, [cloud, cand(64, '2027-03-22', 140, 'Ігор Тестенко', '↔ Переказ (уточніть)')]), []);
  eq(hints(named, [cloud, cand(65, '2027-03-22', 199, 'CLOUDTEST', '', { bank: ['c65', 'CLOUDTEST', -199, 5818, '', ''] })]).map(h => h[0]), [50]);
});

t('B-49: «зазвичай: …» не для описів без отримувача («Переказ на картку»): там історія це суміш різних людей; для названого отримувача лишається', () => {
  const hist = (desc, cats) => cats.map((c, i) => fact(70 + i, '2027-02-1' + i, 510 + i, c, desc));
  const j = hist('Переказ на картку', ['Подарунки', 'Подарунки', 'Оренда житла', 'Оренда житла']).concat(hist('Олена К.', ['Подарунки', 'Подарунки', 'Оренда житла', 'Оренда житла']).map((r, i) => Object.assign(r, { row: 80 + i, bank: ['k' + i, 'Олена К.', -r.b, 4829, '', ''] })));
  const p = C.planImport_(ctx([item('g1', '2027-03-23', -700, 'Переказ на картку', { mcc: 4829 }), item('g2', '2027-03-23', -700, 'Олена К.', { mcc: 4829 })], j));
  const d = id => p.drafts.find(x => x.bank[0] === id).d;
  assert.ok(!/зазвичай/.test(d('g1')), d('g1'));
  assert.ok(/зазвичай: (Подарунки|Оренда житла) \(2 з 4\)/.test(d('g2')), d('g2'));
});

t('B-49: правило не пропонується для опису без отримувача й для «Переказ між своїми рахунками»; запропоновані раніше такі правила крок прибирає, ваші не чіпає', () => {
  const env = setup(), c = env.ctx, sh = env.ss.getSheetByName('Правила'), NEW = K(c, 'NEW_RULE'), OWN = K(c, 'CAT_OWN_MOVE');
  const texts = () => sh.getRange('A5:E204').getValues().filter(r => String(r[0]).indexOf('✨') === 0).map(r => r[1] + ' → ' + r[4]);
  c.learnRule_(env.ss, 'Переказ на картку', 'Подарунки', TODAY, 4829, -510);
  c.learnRule_(env.ss, 'Олена К.', OWN, TODAY, 4829, -510);
  eq(texts(), []);
  c.learnRule_(env.ss, 'PETHOUSE 24', 'Подарунки', TODAY, 5995, -310);
  eq(texts(), ['PETHOUSE → Подарунки'], 'для магазину пропонуємо, як і досі');
  // як після старої версії: два запропоновані правила, яких уже не пропонували б, і ваше власне з тим самим текстом
  const free = sh.getRange('A5:B204').getValues().findIndex(r => !r[0] && !r[1]);
  sh.getRange(5 + free, 1, 3, 7).setValues([[NEW, 'Переказ на картку', 'опис банку', 'усі', OWN, '', 'запропоновано'], [NEW, 'Ігор Тестенко', 'опис банку', 'усі', OWN, '', 'запропоновано'],
    ['так', 'переказ на картку', 'опис банку', 'надходження', 'Інші надходження', '', '']]);
  eq(c.rulesVagueClean_(env.ss), ['Переказ на картку → ' + OWN, 'Ігор Тестенко → ' + OWN]);
  eq(texts(), ['PETHOUSE → Подарунки']);
  assert.ok(sh.getRange('A5:E204').getValues().some(r => r[0] === 'так' && r[1] === 'переказ на картку'), 'ваше правило на місці');
  eq(c.rulesVagueClean_(env.ss), [], 'вдруге нічого');
});

t('B-53: та сама сума, що й план, але факт в іншій категорії того ж типу (план «Підписки», оплата «Інтернет і зв\'язок»): підказка на плані замість мовчання', () => {
  const mob = plan(50, 'Поповнення тест', '2027-03-10', 285, 'Підписки'), rules = [rule({ name: 'Поповнення тест', amt: 285, day: 10 })];
  const kyiv = fact(60, '2027-03-09', 285, 'Інтернет і зв\'язок', 'MOBITEST', { bank: ['j60', 'MOBITEST', -285, 4814, '', ''] });
  const h = C.planHints_(rules, [mob, kyiv], TODAY, TYPES);
  eq(h.map(x => x.row), [50]);
  assert.strictEqual(h[0].text, 'схоже, вже сплачено: 09.03 285 ₴ «MOBITEST» у категорії «Інтернет і зв\'язок»: якщо це він, поставте тут «☑ план виконано»; щоб закривався сам, зробіть категорію правила на «Регулярні» такою самою');
  // не підказка: сума інша (навіть на 5 %), далі ніж ±5 днів, факт уже з тегом плану, факт зайнятий іншим планом, інший тип категорії
  const not = o => eq(C.planHints_(rules, [mob, Object.assign({}, kyiv, o)], TODAY, TYPES), [], JSON.stringify(o));
  not({ b: 299, bank: ['j60', 'MOBITEST', -299, 4814, '', ''] }); not({ key: '2027-03-17' }); not({ d: '[Регулярний] Інтернет тест: 03.2027 · MOBITEST' }); not({ c: 'Заощадження' });
  eq(C.planHints_(rules, [mob, kyiv], TODAY, TYPES, [{ row: 60 }]), [], 'цим фактом уже закрито інший план');
  // чернетка без категорії на ту саму суму важить більше: «оберіть там категорію»
  const both = C.planHints_(rules, [mob, kyiv, cand(61, '2027-03-10', 285, 'Переказ на картку', '↔ Переказ (уточніть)')], TODAY, TYPES);
  assert.ok(/оберіть там категорію «Підписки»/.test(both[0].text), both[0].text);
});

t('B-74: місячний платіж іншого магазину не закриває річний чи квартальний план тієї ж категорії «±25 %» (ні синхронізація, ні імпорт); місячний план і точний отримувач: як і досі', () => {
  const year = rule({ name: 'Онлайн-курс', amt: 940, day: 20, per: 'щороку', from: '2026-03-20' });
  const p3 = plan(50, 'Онлайн-курс', '2027-03-20', 940, 'Підписки');
  const app = k => fact(60 + Number(k.slice(5, 7)), k, 835, 'Підписки', 'CLOUDTEST', { bank: ['a' + k, 'CLOUDTEST', -835, 5818, '', ''] });
  const hist = [app('2027-01-17'), app('2027-02-17'), app('2027-03-17')];
  const KEY = '[Регулярний] Онлайн-курс: 03.2027';
  let w = C.regWanted_([year], [p3].concat(hist), TODAY, '2027-04-30', TYPES);
  assert.ok(w.paid.indexOf(KEY) < 0 && w.state[0].over === '2027-03-20', 'платіж CLOUDTEST 17.03 річний план не закрив: ' + JSON.stringify([w.paid, w.state[0]]));
  // справжня оплата курсу (іншого місячного ритму в неї немає): закриває
  w = C.regWanted_([year], [p3].concat(hist, [fact(70, '2027-03-19', 955, 'Підписки', 'KURSTEST', { bank: ['j70', 'KURSTEST', -955, 8299, '', ''] })]), TODAY, '2027-04-30', TYPES);
  eq(w.done.filter(x => x.key === KEY).map(x => x.fact), [955]);
  // той самий магазин платить раз на рік (торік і зараз): закриває, ритму немає
  w = C.regWanted_([year], [p3, app('2027-03-17')], TODAY, '2027-04-30', TYPES);
  assert.ok(w.paid.indexOf(KEY) >= 0);
  // місячне правило з іншою назвою, ніж у банку: і з історією платежів закривається, як і досі
  const month = rule({ name: 'Сховище тест', amt: 830, day: 17 });
  w = C.regWanted_([month], [plan(51, 'Сховище тест', '2027-03-17', 830, 'Підписки')].concat(hist), TODAY, '2027-04-30', TYPES);
  assert.ok(w.paid.indexOf('[Регулярний] Сховище тест: 03.2027') >= 0);
  // назва правила в описі операції чи «Назва в банку»: ритм не заважає
  w = C.regWanted_([Object.assign({}, year, { bank: 'CLOUDTEST' })], [p3].concat(hist), TODAY, '2027-04-30', TYPES);
  assert.ok(w.paid.indexOf(KEY) >= 0, '«Назва в банку» каже, що це він');
  // імпорт: операція CLOUDTEST з категорією з правила й місячною історією річний план не бере; без історії бере
  const op = { amt: -880, key: '2027-03-17', cat: 'Підписки', desc: 'CLOUDTEST', transfer: false };   // імпорт закриває за ±10 %, тож сума ближча до плану
  const regs = { 'Онлайн-курс': { bank: '', cat: 'Підписки', per: 'щороку' } };
  eq(pick([p3].concat(hist.slice(0, 2)), op, regs), null);
  eq(pick([p3], op, regs).kind, 'one');
  eq(pick([p3].concat(hist.slice(0, 2)), op, { 'Онлайн-курс': { bank: '', cat: 'Підписки', per: 'щомісяця' } }).kind, 'one');
});

t('крок 56 на таблиці версії 55: застарілі підказки зникають з коментарів, чернетка «Видача готівки …» отримує «Вивід готівки», чернетка відомого отримувача: категорію правила, запропоноване правило без отримувача прибрано; ваші факти не змінюються', () => {
  const env = setup(), c = env.ctx, ss = env.ss, j = ss.getSheetByName('Журнал'), reg = ss.getSheetByName('Регулярні'), rules = ss.getSheetByName('Правила');
  const D = k => env.Utilities.parseDate(k, TZ, 'yyyy-MM-dd'), step = K(c, 'STEPS').find(x => x.v === 56), OWN = K(c, 'CAT_OWN_MOVE'), NEW = K(c, 'NEW_RULE');
  assert.ok(step && K(c, 'schemaLast_()') >= 56 && step.done(ss) === true, 'нова таблиця вже така');
  env.docProps.deleteProperty('hints_v56'); env.docProps.setProperty('schema_v', '55');
  assert.strictEqual(step.done(ss), false);
  reg.getRange('A5:V54').clearContent();
  reg.getRange('A5:P6').setValues([['Хмарне сховище', 'Підписки', 140, 26, 'щомісяця', '', '', '', 'так', '', '', '', '', '', '', ''],
    ['Внесок у фонд', 'Благодійність', 1100, 5, 'щомісяця', '', '', '', 'так', '', '', '', '', 'FONDTEST', '', '']]);
  // ваше правило «маркет тест → Продукти» згори (як у таблиці, оновленій зі старої версії, де магазини вище за готівку) і два запропоновані правила
  const free = rules.getRange('A5:B204').getValues().findIndex(r => !r[0] && !r[1]);
  rules.getRange(5 + free, 1, 2, 7).setValues([[NEW, 'Переказ на картку', 'опис банку', 'усі', OWN, '', 'запропоновано'], [NEW, 'PETHOUSE', 'опис банку', 'усі', 'Тварини', '', 'запропоновано']]);
  const top = rules.getRange('A5:G5').getValues();
  rules.getRange('A5:G5').setValues([['так', 'маркет тест', 'опис банку', 'списання', 'Продукти', '', '']]);
  rules.getRange(5 + free + 2, 1, 1, 7).setValues(top);
  const rows = [
    ['2027-03-20', 450, 'Продукти', 'Видача готівки Маркет тест · ⏳ в обробці', DRAFT, 'Видача готівки Маркет тест', 5411],
    ['2027-03-19', 450, 'Продукти', 'Видача готівки Маркет тест', FACT, 'Видача готівки Маркет тест', 5411],
    ['2027-03-23', 112, '↔ Переказ (уточніть)', 'Ігор Тестенко · 💡 схоже на план «Хмарне сховище» 26.03 (140 ₴): оберіть категорію «Підписки», і план закриється', DRAFT, 'Ігор Тестенко', 4829],
    ['2027-03-10', 149, '↔ Переказ (уточніть)', 'Переказ на картку · 💡 схоже на план «Хмарне сховище» 26.03 (140 ₴): оберіть категорію «Підписки», і план закриється · зазвичай: Переказ між своїми рахунками (4 з 4)', DRAFT, 'Переказ на картку', 4829],
    ['2027-03-12', 700, '↔ Переказ (уточніть)', 'Олена К. · зазвичай: Подарунки (2 з 4), Оренда житла (2)', DRAFT, 'Олена К.', 4829],
    ['2027-03-21', 640, '', 'FONDTEST', DRAFT, 'FONDTEST', 8398]];
  const at = c.readJournal_(ss).find(o => o.blank).row;
  j.getRange(at, 1, rows.length, 5).setValues(rows.map(r => [D(r[0]), r[1], r[2], r[3], r[4]]));
  rows.forEach((r, i) => j.getRange(at + i, 25, 1, 4).setValues([['s' + i, r[5], -r[1], r[6]]]));
  kit.recalc(env); c.regPlansSync_(ss); kit.recalc(env);
  const out = step.auto(ss).join('\n'); kit.recalc(env);
  const by = id => c.readJournal_(ss).find(o => o.bank[0] === id);
  eq([by('s0').c, by('s0').e, by('s1').c, by('s1').e], ['Вивід готівки', DRAFT, 'Продукти', FACT], 'чернетка: нова категорія; ваш факт не чіпаємо');
  eq(by('s2').d, 'Ігор Тестенко', '20 % різниці: підказка зникла');
  eq(by('s3').d, 'Переказ на картку · 💡 схоже на план «Хмарне сховище» 26.03 (140 ₴): оберіть категорію «Підписки», і план закриється', '6,4 % і раніше в місяці: підказка лишилась, «зазвичай» для опису без отримувача: ні');
  eq(by('s4').d, 'Олена К. · зазвичай: Подарунки (2 з 4), Оренда житла (2)');
  eq([by('s5').c, by('s5').e], ['Благодійність', FACT], 'відомий отримувач: категорія правила');
  const sug = rules.getRange('A5:E204').getValues().filter(r => r[0] === NEW).map(r => r[1]);
  eq(sug, ['PETHOUSE']);
  assert.ok(/З коментарів у журналі прибрано: «схоже на план» 1, «зазвичай» 1\./.test(out) && /прибрано запропоновані правила.*Переказ на картку → /.test(out), out);
  assert.ok(/Виправлено чернеток: 20\.03 Видача готівки Маркет тест 450 ₴: «Продукти» → «Вивід готівки»\./.test(out) && /Зараз таких рядків: 1, найстаріший від 20\.03/.test(out), out);
  assert.ok(/Чернеток, що отримали категорію: 1\./.test(out) && out.indexOf('\u2014') < 0, out);
  assert.strictEqual(step.done(ss), true);
  const snap = JSON.stringify(c.readJournal_(ss).filter(o => !o.blank).map(o => [o.key, o.b, o.c, o.d, o.e]));
  step.auto(ss); kit.recalc(env);
  assert.strictEqual(JSON.stringify(c.readJournal_(ss).filter(o => !o.blank).map(o => [o.key, o.b, o.c, o.d, o.e])), snap, 'вдруге нічого не міняє');
});

console.log(n + ' тестів пройшло');
