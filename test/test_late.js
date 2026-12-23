// Плани, які закриваються не тим платежем (0.5.25): місяць у назві отримувача (B-42), ваш «☑» і один переказ на два борги (B-43), платіж, що
// запізнився: спершу найстаріший несплачений місяць (B-48). Дані вигадані. «Зараз» застигло на 10.03.2027.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock');
const kit = require('./perfkit');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const eq = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const TZ = 'Europe/Kiev', FACT = '✅ факт', DONE = '☑ план виконано', PLAN = '🔁 план регулярний', RED = '↔ Переказ (уточніть)', OWE = 'Повернення боргу', PARTS = 'Кредит / розстрочка';

function setup() {
  const env = makeEnv();
  kit.freeze(env, kit.T0);
  env.ss.insertSheet('Аркуш1'); env.ctx.setupTemplate(); env.ctx.modSet_(env.ss, 'debts', true);
  env.ss.getSheetByName('Регулярні').getRange('A5:V54').clearContent();
  return env;
}
const D = (env, k) => env.Utilities.parseDate(k, TZ, 'yyyy-MM-dd'), reg = env => env.ss.getSheetByName('Регулярні'), jr = env => env.ss.getSheetByName('Журнал');
/** Рядок «Регулярних»: { name, cat, amt, day, from, kind, total, bank }. */
const put = (env, x) => { const i = reg(env).getRange('A5:A54').getValues().findIndex(r => !r[0]);
  reg(env).getRange(5 + i, 1, 1, 16).setValues([[x.name, x.cat, x.amt, x.day, 'щомісяця', x.from ? D(env, x.from) : '', '', '', 'так', '', x.kind || '', x.total || '', '', x.bank || '', '', '']]); };
/** Рядки журналу: [дата, сума, категорія, коментар, статус, опис банку?, сума банку?]. */
function journal(env, rows) {
  const at = env.ctx.readJournal_(env.ss).find(o => o.blank).row;
  jr(env).getRange(at, 1, rows.length, 5).setValues(rows.map(r => [D(env, r[0]), r[1], r[2], r[3], r[4]]));
  rows.forEach((r, i) => { if (r[5]) jr(env).getRange(at + i, 25, 1, 4).setValues([['x' + at + i, r[5], -r[1], 4829]]); });
  kit.recalc(env);
}
const sync = env => { env.ctx.regPlansSync_(env.ss); kit.recalc(env); };
const J = env => env.ctx.readJournal_(env.ss).filter(o => !o.blank), find = (env, d) => J(env).filter(o => o.d.indexOf(d) === 0).map(o => [o.key, o.b, o.e, o.d]);
const R = (env, name) => { const v = reg(env).getRange('A5:U54').getValues().find(r => String(r[0]) === name); return { state: v[9], paid: v[16], left: v[17], bank: v[13] }; };
const at = (env, key) => Math.floor(env.Utilities.parseDate(key + ' 12:00:00', TZ, 'yyyy-MM-dd HH:mm:ss').getTime() / 1000);
let id = 0;
/** Операції з банку: [дата, опис, сума зі знаком, { comment, counterName }]. */
function bank(env, list) {
  const c = env.ctx, acc = c.accList_(env.ss)[0] || c.accEnsure_(env.ss, { key: 'test', name: 'Mono Чорна *4321', bank: 'Mono' });
  const items = list.map(x => Object.assign({ id: 'z' + (++id), time: at(env, x[0]), description: x[1], amount: Math.round(x[2] * 100), mcc: 4829, hold: false }, x[3] || {}));
  const r = c.bankIngest_(env.ss, { acc: acc, items: items, dateOf: it => env.Utilities.formatDate(new Date(it.time * 1000), TZ, 'yyyy-MM-dd'), timeOf: () => '', src: 'mono' });
  kit.recalc(env);
  return { plan: r.plan, rows: items.map(it => J(env).find(o => o.bank[0] === it.id)) };
}

t('B-42, назва без місяця: «за грудень», «за грудень 2026 року», «грудень 2026», «за 12.2026», for December; прізвище «Травень» і «Листопадний» лишаються', () => {
  const c = makeEnv().ctx;
  eq(['Обслуговування картки за грудень', 'Обслуговування картки за січень 2027 року', 'Обслуговування картки грудень 2026', 'Обслуговування картки за 12.2026', 'Обслуговування картки за Лютий'].map(c.noMonth_),
    Array(5).fill('Обслуговування картки'));
  assert.strictEqual(c.noMonth_('CLOUDTEST for December'), 'CLOUDTEST');
  eq(['ФОП Травень Олена', 'Листопадний сад', 'АТБ 12.2026', 'Переказ на картку'].map(c.noMonth_), ['ФОП Травень Олена', 'Листопадний сад', 'АТБ 12.2026', 'Переказ на картку']);
  assert.ok(c.payeeSame_('Обслуговування картки за грудень', 'Обслуговування картки за січень'));
  assert.ok(!c.payeeSame_('Обслуговування картки за грудень', 'Комісія за грудень'), 'спільний лише місяць: інший отримувач');
  assert.strictEqual(c.payeeShow_('', 'Обслуговування картки за грудень 2026'), 'Обслуговування картки');
  const hist = c.histMap_([1, 2, 3].map(i => ({ row: i, e: FACT, c: 'Підписки', bank: ['h' + i, 'Абонплата тест за ' + ['січень', 'лютий', 'березень'][i - 1], -90, 0] })));
  assert.strictEqual(c.histGuess_(hist, -90, 'Абонплата тест за квітень').cat, 'Підписки', 'історія теж без місяця');
  eq(c.suggestRule_([], 'Абонплата тест за квітень 2027', 'Підписки'), { text: 'Абонплата тест', category: 'Підписки' }, 'запропоноване правило підійде й наступного місяця');
});

t('B-42 з банку: план, чий отримувач записаний з місяцем («… за лютий»), закривається й «… за березень», за будь-якої суми; новий отримувач запам\'ятовується без місяця', () => {
  const env = setup();
  put(env, { name: 'Картка тест', cat: 'Підписки', amt: 290, day: 10, bank: 'Обслуговування картки за лютий' });
  put(env, { name: 'Хмарне сховище', cat: 'Підписки', amt: 340, day: 11 });
  sync(env);
  const r = bank(env, [['2027-03-10', 'Обслуговування картки за березень', -310], ['2027-03-10', 'CLOUDTEST за березень 2027', -340]]);
  eq(r.rows.map(o => [o.c, o.e, o.d.split(' · ')[0]]), [['Підписки', FACT, '[Регулярний] Картка тест: 03.2027'], ['Підписки', FACT, '[Регулярний] Хмарне сховище: 03.2027']]);
  sync(env);
  assert.strictEqual(R(env, 'Хмарне сховище').bank, 'CLOUDTEST'); assert.ok(/✓ цього місяця сплачено/.test(R(env, 'Картка тест').state), R(env, 'Картка тест').state);
});

const two = env => {
  put(env, { name: 'Борг Олені', cat: OWE, amt: 1900, day: 5, from: '2027-03-01', kind: 'позика: я винен', total: 7600 });
  put(env, { name: 'Борг Ігорю', cat: OWE, amt: 460, day: 5, from: '2027-03-01', kind: 'позика: я винен', total: 1380 });
};
t('B-43: один переказ на два борги, обидва «☑» ваші: кожен борг меншає на свою суму, а не один на весь переказ; у коментарях факти 1 900 і 460', () => {
  const env = setup(); two(env);
  journal(env, [['2027-03-05', 1900, OWE, '[Регулярний] Борг Олені: 03.2027', DONE], ['2027-03-05', 460, OWE, '[Регулярний] Борг Ігорю: 03.2027', DONE],
    ['2027-03-02', 2360, OWE, 'Переказ на картку', FACT, 'Переказ на картку']]);
  sync(env);
  eq([R(env, 'Борг Олені').left, R(env, 'Борг Олені').paid, R(env, 'Борг Ігорю').left, R(env, 'Борг Ігорю').paid], [5700, 1900, 920, 460]);
  eq(find(env, '[Регулярний] Борг ').filter(x => x[2] === DONE).map(x => x[3]).sort(), ['[Регулярний] Борг Ігорю: 03.2027 · ✓ факт 02.03.2027 · 460 ₴ · ваш ☑', '[Регулярний] Борг Олені: 03.2027 · ✓ факт 02.03.2027 · 1 900 ₴ · ваш ☑']);
  // те, що скрипт записав раніше («✓ факт … 2 360 ₴ · ваш ☑»), виправляється саме
  const row = J(env).find(o => /Борг Олені: 03/.test(o.d) && o.e === DONE).row;
  jr(env).getRange(row, 4).setValue('[Регулярний] Борг Олені: 03.2027 · ✓ факт 02.03.2027 · 2 360 ₴ · ваш ☑');
  sync(env); assert.strictEqual(R(env, 'Борг Олені').left, 5700); assert.ok(find(env, '[Регулярний] Борг Олені: 03').some(x => / · 1 900 ₴ · ваш ☑$/.test(x[3])));
  const was = JSON.stringify(J(env).map(o => [o.key, o.b, o.d, o.e])); sync(env); assert.strictEqual(JSON.stringify(J(env).map(o => [o.key, o.b, o.d, o.e])), was, 'удруге нічого не міняється');
});

t('B-43: ваш «☑» важливіший за приблизну суму: переказ на 20 % більший не його (рахується сума «☑»), на 5 %: він; факту вже немає: лишається ваш «☑» без «✓ факт»', () => {
  const run = (sum, note) => { const env = setup(); two(env);
    journal(env, [['2027-03-05', 1900, OWE, '[Регулярний] Борг Олені: 03.2027' + (note || ''), DONE]].concat(sum ? [['2027-03-04', sum, OWE, 'Переказ на картку', FACT, 'Переказ на картку']] : [])); sync(env); return env; };
  assert.strictEqual(R(run(2280), 'Борг Олені').left, 5700); assert.strictEqual(R(run(1990), 'Борг Олені').left, 5610);
  const env = run(0, ' · ✓ факт 04.03.2027 · 2 280 ₴ · ваш ☑');
  assert.strictEqual(R(env, 'Борг Олені').left, 5700); eq(find(env, '[Регулярний] Борг Олені: 03').map(x => x.slice(2)), [[DONE, '[Регулярний] Борг Олені: 03.2027']]);
});

t('B-43 без «☑»: переказ рівно на два несплачені плани тієї ж категорії закриває обидва; план іншої категорії до цього не домішується', () => {
  const env = setup(); two(env); sync(env);
  journal(env, [['2027-03-05', 1900, OWE, '[Регулярний] Борг Олені: 03.2027', PLAN], ['2027-03-05', 460, OWE, '[Регулярний] Борг Ігорю: 03.2027', PLAN], ['2027-03-06', 2360, OWE, 'обидва борги', FACT]]);
  sync(env);
  eq([R(env, 'Борг Олені').left, R(env, 'Борг Ігорю').left], [5700, 920]); eq(find(env, '[Регулярний] Борг ').filter(x => /03\.2027/.test(x[3])).map(x => x[2]), [DONE, DONE]);
  const e2 = setup();
  put(e2, { name: 'Борг Олені', cat: OWE, amt: 1900, day: 5, from: '2027-03-01', kind: 'позика: я винен', total: 7600 }); put(e2, { name: 'Спорт тест', cat: 'Спорт', amt: 460, day: 5 });
  journal(e2, [['2027-03-05', 460, 'Спорт', '[Регулярний] Спорт тест: 03.2027', PLAN], ['2027-03-06', 2360, OWE, 'борг', FACT]]);
  sync(e2);
  assert.strictEqual(R(e2, 'Борг Олені').left, 5240, 'несплачений план іншої категорії: увесь переказ у борг, як і раніше');
  assert.ok(find(e2, '[Регулярний] Спорт тест: 03.2027').every(x => x[2] === PLAN));
});

t('B-48 з банку: борг, оплачений на 8 днів пізніше, закриває прострочений місяць, а не наступний; дві оплати поспіль: старіший, потім новіший', () => {
  const env = setup();
  put(env, { name: 'Крісло тест', cat: PARTS, amt: 1430, day: 28, from: '2027-01-28', kind: 'частинами', total: 7150 });
  journal(env, [['2027-01-28', 1430, PARTS, '[Регулярний] Крісло тест: 01.2027 · Олена Коваленко', FACT, 'Олена Коваленко'], ['2027-02-28', 1430, PARTS, '[Регулярний] Крісло тест: 02.2027', PLAN]]);
  sync(env); assert.ok(/⚠️ прострочено 28\.02/.test(R(env, 'Крісло тест').state));
  let r = bank(env, [['2027-03-08', 'Олена Коваленко', -1430]]);
  eq(r.rows[0].d.split(' · ')[0], '[Регулярний] Крісло тест: 02.2027'); sync(env);
  assert.ok(/^наступний 28\.03 · 1 430 ₴ · лишилось 4 290 ₴/.test(R(env, 'Крісло тест').state), R(env, 'Крісло тест').state);
  r = bank(env, [['2027-03-09', 'Олена Коваленко', -1430]]);
  eq(r.rows[0].d.split(' · ')[0], '[Регулярний] Крісло тест: 03.2027');
});

t('B-48 з банку: «Погашення X» на 12 днів пізніше і «Погашення наступного платежу X»: спершу прострочений місяць', () => {
  const env = setup();
  put(env, { name: 'Навушники', cat: PARTS, amt: 210.5, day: 26, from: '2027-01-26', kind: 'частинами', total: 2105, bank: 'MEBLIMAX' });
  journal(env, [['2027-01-26', 210.5, PARTS, '[Регулярний] Навушники: 01.2027 · Платіж MEBLIMAX - monomarket', FACT, 'Платіж MEBLIMAX - monomarket'], ['2027-02-26', 210.5, PARTS, '[Регулярний] Навушники: 02.2027', PLAN]]);
  sync(env);
  const r = bank(env, [['2027-03-09', 'Погашення MEBLIMAX - monomarket', -210.5], ['2027-03-10', 'Погашення наступного платежу MEBLIMAX - monomarket', -210.5]]);
  eq(r.rows.map(o => o.d.split(' · ')[0]), ['[Регулярний] Навушники: 02.2027', '[Регулярний] Навушники: 03.2027']);
  sync(env); assert.strictEqual(R(env, 'Навушники').left, 1473.5);
});

t('B-48 з банку: звичайний платіж, що запізнився, закриває прострочений план, а не наперед наступний місяць; біля дати наступного: наступний; дві однакові суми різних категорій: питає', () => {
  const mk = (extra) => { const env = setup(); put(env, { name: 'Оренда тест', cat: 'Оренда житла', amt: 9400, day: 27, from: '2027-02-01' }); (extra || []).forEach(x => put(env, x));
    journal(env, [['2027-02-27', 9400, 'Оренда житла', '[Регулярний] Оренда тест: 02.2027', PLAN]]); sync(env); return env; };
  let env = mk(), r = bank(env, [['2027-03-08', 'Переказ на картку', -9400]]);
  eq(r.rows[0].d.split(' · ')[0], '[Регулярний] Оренда тест: 02.2027'); sync(env);
  assert.ok(/^наступний 27\.03/.test(R(env, 'Оренда тест').state), R(env, 'Оренда тест').state);
  env = mk(); kit.freeze(env, Date.UTC(2027, 2, 24, 10)); r = bank(env, [['2027-03-24', 'Переказ на картку', -9400]]);
  eq(r.rows[0].d.split(' · ')[0], '[Регулярний] Оренда тест: 03.2027', 'за 3 дні до дати березня: березень');
  env = mk([{ name: 'Курс тест', cat: 'Навчання', amt: 9400, day: 1, from: '2027-02-01' }]);
  journal(env, [['2027-03-01', 9400, 'Навчання', '[Регулярний] Курс тест: 03.2027', PLAN]]);
  r = bank(env, [['2027-03-09', 'Переказ на картку', -9400]]);
  eq([r.rows[0].c, / · 💡 підходить до двох планів: /.test(r.rows[0].d)], [RED, true], r.rows[0].d);
});

t('B-48 у журналі: ваш запис тієї ж категорії, що запізнився, закриває прострочений план; без простроченого плану в журналі борг місяці не зсуває', () => {
  const env = setup();
  put(env, { name: 'Комуналка тест', cat: 'Комуналка', amt: 3100, day: 26, from: '2027-02-01' });
  journal(env, [['2027-02-26', 3100, 'Комуналка', '[Регулярний] Комуналка тест: 02.2027', PLAN], ['2027-03-07', 2950, 'Комуналка', 'за лютий, готівка', FACT]]);
  sync(env);
  eq(find(env, '[Регулярний] Комуналка тест: ').map(x => [/: (\d\d\.\d{4})/.exec(x[3])[1], x[2]]).sort(), [['02.2027', DONE], ['03.2027', PLAN], ['04.2027', PLAN]]);
  // борг веде облік з січня, але плану січня в журналі немає (облік почато пізніше): платежі йдуть у свої місяці
  const e2 = setup();
  put(e2, { name: 'Борг Олені', cat: OWE, amt: 1900, day: 8, from: '2027-01-08', kind: 'позика: я винен', total: 7600 });
  journal(e2, [['2027-02-08', 1900, OWE, 'повернув', FACT], ['2027-03-08', 1900, OWE, 'повернув', FACT]]);
  sync(e2);
  assert.ok(/✓ цього місяця сплачено; наступний 08\.04/.test(R(e2, 'Борг Олені').state), R(e2, 'Борг Олені').state); assert.strictEqual(R(e2, 'Борг Олені').left, 3800);
});

console.log(n + ' tests passed');
