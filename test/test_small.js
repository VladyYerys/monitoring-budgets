// Блок 5.7 (0.5.21): дрібне. «Усі» на «charts_mob» (B-05), «Шаблон: версія» (B-07), сталий порядок операції й комісії (B-12),
// ваші правки синього плану (B-16), «Банк: залишок після операції» з лімітом на час операції (B-29). Дані вигадані.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock');
const K = (c, s) => vm.runInContext(s, c);
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const eq = (a, b, m) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), m);             // масиви з контексту скрипта: інший realm
const TZ = 'Europe/Kiev', TOKEN = 'uTestToken' + 'x'.repeat(30);

function setup(opts) {
  const env = makeEnv(opts || {});
  env.ss.insertSheet('Аркуш1');
  env.ctx.setupTemplate();
  return env;
}
const day = (env, d) => env.Utilities.formatDate(new Date(Date.now() + (d || 0) * 86400000), TZ, 'yyyy-MM-dd');
const D = (env, k) => env.Utilities.parseDate(k, TZ, 'yyyy-MM-dd');

// Mono з вікнами: віддає лише операції в [from, to] запиту (як test_mono.js)
function monoSetup(items, accounts) {
  const env = setup({ promptText: TOKEN }), state = { items: items || [], accounts: accounts };
  env.state = state;
  env.ctx.UrlFetchApp.fetch = (url) => {
    env.calls.fetch.push(url);
    const R = (code, body) => ({ getResponseCode: () => code, getContentText: () => (typeof body === 'string' ? body : JSON.stringify(body)) });
    if (/client-info$/.test(url)) return R(200, { name: 'Тест', accounts: state.accounts });
    const m = url.match(/\/personal\/statement\/([^/]+)\/(\d+)\/(\d+)$/);
    if (m) return R(200, state.items.filter(it => it.time >= +m[2] && it.time <= +m[3]).sort((a, b) => b.time - a.time));
    return R(404, 'no');
  };
  return env;
}
const sec = (env, key, hhmm) => Math.floor(env.Utilities.parseDate(key + ' ' + hhmm + ':00', TZ, 'yyyy-MM-dd HH:mm:ss').getTime() / 1000);
const acc = bal => [{ id: 'acc1', currencyCode: 980, type: 'black', creditLimit: 5000000, balance: bal, iban: 'UA00TEST', maskedPan: ['000000******4321'] }];

/* ---------- B-05, B-07 ---------- */

t('B-05: «charts_mob», «Непомітні витрати»: «Усі» формулою ="Усі"; стара таблиця з =="Усі" (#ERROR!): крок 49 виправляє', () => {
  const env = setup(), c = env.ctx, mob = env.ss.getSheetByName('charts_mob'), cell = mob.getRange(19 + K(c, 'CH_HOLES'), 7);
  assert.strictEqual(cell.getFormula(), '="Усі"', 'нова таблиця');
  assert.strictEqual(c.smallOk49_(env.ss), true);
  cell.setFormula('=="Усі"');
  assert.strictEqual(c.smallOk49_(env.ss), false);
  const lines = c.stepSmall49_(env.ss);
  assert.strictEqual(cell.getFormula(), '="Усі"');
  assert.ok(lines.some(l => /«Усі» без #ERROR!/.test(l)), lines.join('\n'));
  assert.strictEqual(c.smallOk49_(env.ss), true);
});

t('B-07: «Налаштування», B9 «Шаблон: версія» з кожною версією коду (раз на версію); ваше на місці підпису не чіпає', () => {
  const env = setup(), c = env.ctx, set = env.ss.getSheetByName('Налаштування'), dp = env.docProps, V = K(c, 'TEMPLATE_VERSION');
  assert.strictEqual(set.getRange('B9').getValue(), V, 'нова таблиця');
  set.getRange('B9').setValue('0.2.0'); dp.deleteProperty('set_version');
  assert.strictEqual(c.schemaTick_(env.ss), false, 'кроків немає');
  assert.strictEqual(set.getRange('B9').getValue(), V);
  assert.strictEqual(dp.getProperty('set_version'), V);
  set.getRange('B9').setValue('0.2.0');
  c.schemaTick_(env.ss);
  assert.strictEqual(set.getRange('B9').getValue(), '0.2.0', 'тієї ж версії коду вдруге не пише');
  dp.deleteProperty('set_version'); set.getRange('A9:B9').setValues([['Мій підпис', 'моє']]);
  c.schemaTick_(env.ss);
  assert.strictEqual(set.getRange('B9').getValue(), 'моє', 'не шаблонний підпис: не чіпаємо');
});

/* ---------- B-12 ---------- */

t('B-12: операція, її комісія й «разом з» того самого часу: сталий порядок (у минулому комісія й «разом з» над операцією), повторне сортування нічого не міняє', () => {
  const c = setup().ctx, today = '2026-12-02';
  const R = (id, s, sum) => ({ v: ['2026-11-20', sum, 'Продукти', 'x', '✅ факт', '', '', ''], b: [id, 'опис', -sum, 5411, '', ''], s: s, a: '', key: '2026-11-20' });
  const none = () => ({ v: ['', '', '', '', '', '', '', ''], b: ['', '', '', '', '', ''], s: '', a: '', key: '' });
  const rows = [R('aa', 1000, 100), R('aa#fee', 1000, 5), R('bb', 2000, 300), R('bb#2', 2000, 200), none(), none(), none(), none(), none(), none()];
  const ids = o => o.filter(x => x.b && x.b[0]).map(x => x.b[0]);
  const a = c.planOrder_(rows, today, { now: 5000, waitIncomplete: false });
  assert.ok(a, 'перший раз: новий порядок');
  eq(ids(a), ['bb#2', 'bb', 'aa#fee', 'aa'], 'найновіше зверху; комісія й «разом з» над операцією');
  assert.strictEqual(c.planOrder_(a, today, { now: 6000, waitIncomplete: false }), null, 'вдруге: без змін');
  // у майбутньому навпаки: операція, «разом з», комісія
  const F = (id, s) => ({ v: ['2026-12-20', 10, 'Продукти', 'x', 'план', '', '', ''], b: [id, '', '', '', '', ''], s: s, a: '', key: '2026-12-20' });
  const b = c.planOrder_([F('cc#fee', 7000), F('cc', 7000), F('cc#2', 7000), none(), none(), none(), none(), none()], today, { now: 8000, waitIncomplete: false });
  eq(ids(b).slice(0, 3), ['cc', 'cc#2', 'cc#fee']);
  assert.strictEqual(c.planOrder_(b, today, { now: 9000, waitIncomplete: false }), null);
});

t('B-12: журнал: sortCore_ удруге нічого не переписує (операція з комісією й «разом з» того самого часу)', () => {
  const env = setup(), c = env.ctx, j = env.ss.getSheetByName('Журнал'), k = day(env, -3), ts = Date.now() - 3 * 86400000;
  j.getRange('A5:E8').setValues([[D(env, k), 300, 'Продукти', 'TECHNOMIX', '✅ факт'], [D(env, k), 6, 'Комісії й відсотки банку', 'Комісія · TECHNOMIX', '✅ факт'],
    [D(env, k), 450, 'Продукти', 'HOMEMAX · разом з «Навушники»', '✅ факт'], [D(env, k), 150, 'Продукти', 'HOMEMAX · разом з «Кавоварка»', '✅ факт']]);
  j.getRange('Y5:AE8').setValues([['t1', 'TECHNOMIX', -300, 5732, '', '', ts], ['t1#fee', 'Комісія · TECHNOMIX', -6, 5732, '', '', ts],
    ['h1', 'HOMEMAX', -600, 5200, '', '', ts - 60000], ['h1#2', 'HOMEMAX', 0, 5200, '', '', ts - 60000]]);
  env.docProps.setProperty('lastEdit', '0');
  c.sortCore_(env.ss);
  assert.strictEqual(c.sortCore_(env.ss), false, 'удруге порядок той самий');
  assert.strictEqual(c.sortCore_(env.ss), false);
  const ids = c.readJournal_(env.ss).filter(o => o.bank && o.bank[0]).map(o => o.bank[0]);
  assert.ok(ids.indexOf('t1#fee') < ids.indexOf('t1') && ids.indexOf('h1#2') < ids.indexOf('h1'), ids.join(','));
});

/* ---------- B-16 ---------- */

t('B-16, чисті: план з вашим дописаним текстом; текст лишається й у «✓ факт …»; «ваш ☑» окремо', () => {
  const c = setup().ctx, key = '[Регулярний] Оренда тест: 01.2027';
  assert.ok(c.planOf_(key, key) && c.planOf_(key + ' · уточнити суму', key) && !c.planOf_(key + 'x', key) && !c.planOf_('[Регулярний] Оренда тест: 02.2027', key));
  assert.strictEqual(c.planTail_(key + ' · уточнити суму', key), 'уточнити суму');
  assert.strictEqual(c.planTail_(key + ' · ✓ факт 27.01.2027 · 9 700 ₴ · уточнити суму · ваш ☑', key), 'уточнити суму');
  assert.strictEqual(c.planTail_(key + ' · ✓ факт 27.01.2027 · 9 700 ₴', key), '');
  assert.strictEqual(c.doneNote_(key + ' · уточнити суму', '2027-01-27', 9700), key + ' · ✓ факт 27.01.2027 · 9 700 ₴ · уточнити суму');
  assert.strictEqual(c.doneNote_(key + ' · ✓ факт 26.01.2027 · 9 400 ₴ · уточнити суму', '2027-01-27', 9700), key + ' · ✓ факт 27.01.2027 · 9 700 ₴ · уточнити суму');
  assert.strictEqual(c.doneNote_(key, '2027-01-27', 9700), key + ' · ✓ факт 27.01.2027 · 9 700 ₴', 'без вашого тексту: як і раніше');
  const p = c.doneParse_(key + ' · ✓ факт 27.01.2027 · 9 700 ₴ · уточнити суму');
  assert.ok(p && p.key === key && p.date === '2027-01-27' && p.fact === 9700, JSON.stringify(p));
});

t('B-16: синій план: ваші сума, дата й дописаний коментар лишаються, «✎» каже, що на «Регулярних» інакше; змінили правило: план знову за ним; виконано: коментар і в «☑»', () => {
  const env = setup(), c = env.ctx, r = env.ss.getSheetByName('Регулярні'), j = env.ss.getSheetByName('Журнал');
  const nx = c.addDays_(c.lastDayOf_(day(env, 0).slice(0, 7)), 1).slice(0, 7), mm = nx.slice(5) + '.' + nx.slice(0, 4);   // наступний місяць: план завжди попереду
  const key = '[Регулярний] Оренда тест: ' + mm;
  const free = 5 + r.getRange('A5:A54').getValues().findIndex(x => !x[0]);
  r.getRange('A' + free + ':I' + free).setValues([['Оренда тест', 'Оренда житла', 9400, 27, 'щомісяця', '', '', '', 'так']]);
  c.regPlansSync_(env.ss);
  const plans = () => c.readJournal_(env.ss).filter(o => o.d.indexOf(key) === 0);
  const at = () => 5 + r.getRange('A5:A54').getValues().findIndex(x => x[0] === 'Оренда тест');
  let p = plans()[0];
  assert.ok(plans().length === 1 && p.key === nx + '-27' && p.b === 9400 && p.d === key, JSON.stringify(plans().map(o => [o.key, o.b, o.d])));
  // ваша правка цього місяця: сума, дата й коментар
  j.getRange(p.row, 1, 1, 4).setValues([[D(env, nx + '-25'), 9100, 'Оренда житла', key + ' · уточнити суму']]);
  const s = c.regPlansSync_(env.ss);
  p = plans()[0];
  assert.strictEqual(plans().length, 1, 'без нового рядка');
  assert.ok(p.key === nx + '-25' && p.b === 9100 && p.d === key + ' · уточнити суму' && p.e === '🔁 план регулярний', JSON.stringify([p.key, p.b, p.d, p.e]));
  assert.ok(s.kept === 1 && s.added === 0 && s.removed === 0, JSON.stringify(s));
  assert.strictEqual(p.bank[1], '✎ ваші сума й дата на цей місяць; на «Регулярних» 9 400 ₴, 27.' + nx.slice(5) + ': змініть там, щоб діяло щомісяця');
  assert.ok(String(j.getRange(p.row, 11).getFormula()).indexOf('"✎"') >= 0, '«Прогноз» (K) показує «✎»');
  const s2 = c.regPlansSync_(env.ss);
  assert.ok(s2.updated === 0 && s2.added === 0 && s2.removed === 0 && plans()[0].b === 9100, 'вдруге: так само');
  // лише сума
  j.getRange(p.row, 1).setValue(D(env, nx + '-27'));
  c.regPlansSync_(env.ss);
  assert.strictEqual(plans()[0].bank[1], '✎ ваша сума на цей місяць; на «Регулярних» 9 400 ₴: змініть там, щоб діяло щомісяця');
  // змінили правило: план знову за ним (ваш коментар лишається), «✎» немає
  r.getRange('C' + at()).setValue(9700);
  c.regPlansSync_(env.ss);
  p = plans()[0];
  assert.ok(plans().length === 1 && p.key === nx + '-27' && p.b === 9700 && p.d === key + ' · уточнити суму', JSON.stringify([p.key, p.b, p.d]));
  assert.strictEqual(p.bank[1], '');
  // виконано: факт тієї ж категорії; ваш текст і в «☑ план виконано»
  const fr = c.readJournal_(env.ss).find(o => o.blank).row;
  j.getRange(fr, 1, 1, 5).setValues([[D(env, nx + '-27'), 9700, 'Оренда житла', 'переказ орендодавцю', '✅ факт']]);
  c.regPlansSync_(env.ss);
  p = plans().find(o => o.e === '☑ план виконано');
  assert.ok(p && p.d === key + ' · ✓ факт 27.' + mm + ' · 9 700 ₴ · уточнити суму', JSON.stringify(plans().map(o => [o.e, o.d])));
  assert.strictEqual(plans().filter(o => o.e === '🔁 план регулярний').length, 0);
  // факт прибрали: знову план, з вашим текстом
  j.getRange(fr, 1, 1, 5).setValues([['', '', '', '', '']]);
  c.regPlansSync_(env.ss);
  p = plans()[0];
  assert.ok(plans().length === 1 && p.e === '🔁 план регулярний' && p.d === key + ' · уточнити суму', JSON.stringify(plans().map(o => [o.e, o.d])));
});

t('B-16: таблиця до 0.5.21 (скрипт ще не пам\'ятає планів): перша синхронізація ставить план за правилом, далі ваша правка лишається', () => {
  const env = setup(), c = env.ctx, r = env.ss.getSheetByName('Регулярні'), j = env.ss.getSheetByName('Журнал');
  const nx = c.addDays_(c.lastDayOf_(day(env, 0).slice(0, 7)), 1).slice(0, 7), key = '[Регулярний] Хмарне сховище: ' + nx.slice(5) + '.' + nx.slice(0, 4);
  const free = 5 + r.getRange('A5:A54').getValues().findIndex(x => !x[0]);
  r.getRange('A' + free + ':I' + free).setValues([['Хмарне сховище', 'Підписки', 340, 22, 'щомісяця', '', '', '', 'так']]);
  c.regPlansSync_(env.ss);
  const plan = () => c.readJournal_(env.ss).find(o => o.d === key);
  env.docProps.deleteProperty('reg_set');
  j.getRange(plan().row, 2).setValue(360);
  c.regPlansSync_(env.ss);
  assert.strictEqual(plan().b, 340, 'не знаємо, ваша це правка чи нове правило: як і раніше, за правилом');
  j.getRange(plan().row, 2).setValue(360);
  c.regPlansSync_(env.ss);
  assert.strictEqual(plan().b, 360, 'тепер ваша правка лишається');
});

/* ---------- B-29 ---------- */

t('B-29, чисті: ліміт на час операції з круглих стрибків залишку; комісія окремим рядком; однаковий час ланцюжком; вікна назад з межею', () => {
  const c = setup().ctx;
  // свої: 2 000 → −400 → +700 | ліміт 30 000 → 50 000 | −1 200 → переказ 300 і комісія 6 (окремо)
  const ops = () => [
    { id: 'q1', time: 100, amount: -40000, _bal: 3160000 }, { id: 'q2', time: 200, amount: 70000, _bal: 3230000 },
    { id: 'q3', time: 300, amount: -120000, _bal: 5110000 }, { id: 'q4', time: 400, amount: -30000, _bal: 5080000 }, { id: 'q4#fee', time: 400, amount: -600, _bal: 5079400 }];
  const own = (o) => o.map(x => [x.id, (x._bal - x._shift) / 100]);
  let a = ops(), res = c.limitShifts_(a, 5000000, null);
  eq(own(a), [['q1', 1600], ['q2', 2300], ['q3', 1100], ['q4', 800], ['q4#fee', 794]]);
  assert.strictEqual(res.shift, 3000000);
  // вікнами назад (новіші спершу), q3 в обох вікнах
  const all = ops(), w2 = [all[2], all[3], all[4]], w1 = [all[0], all[1], Object.assign({}, all[2])];
  const r2 = c.limitShifts_(w2, 5000000, null), r1 = c.limitShifts_(w1, r2.shift, r2.edge);
  eq(own(all), [['q1', 1600], ['q2', 2300], ['q3', 1100], ['q4', 800], ['q4#fee', 794]]);
  assert.strictEqual(r1.shift, 3000000);
  // некругла розбіжність (бракує операції 613,40): не ліміт
  a = [{ id: 'x1', time: 1, amount: -10000, _bal: 1000000 }, { id: 'x2', time: 2, amount: -10000, _bal: 928660 }];
  c.limitShifts_(a, 500000, null);
  eq(a.map(x => x._shift), [500000, 500000]);
  // однаковий час у зворотному порядку: ланцюжок залишків, без хибного «стрибка»
  a = [{ id: 'p', time: 1, amount: -1000, _bal: 1000000 }, { id: 'b', time: 5, amount: 300000, _bal: 1200000 }, { id: 'a', time: 5, amount: -100000, _bal: 900000 }];
  c.limitShifts_(a, 500000, null);
  eq(a.map(x => x._shift), [500000, 500000, 500000]);
  eq(c.chainOrder_(a).map(x => x.id), ['p', 'a', 'b']);
});

t('B-29: щоденний імпорт: AD = ваш залишок тоді (ліміт до зміни 30 000, після 50 000), а не банк мінус нинішній ліміт', () => {
  const env = monoSetup([], acc(5079400)), c = env.ctx, k = day(env, -1);
  env.state.items = [
    { id: 'd1', time: sec(env, k, '10:01'), description: 'TECHNOMIX', mcc: 5732, amount: -40000, balance: 3160000, commissionRate: 0 },
    { id: 'd2', time: sec(env, k, '10:02'), description: 'Від: Олена Коваленко', mcc: 4829, amount: 70000, balance: 3230000, commissionRate: 0 },
    { id: 'd3', time: sec(env, k, '10:04'), description: 'HOMEMAX', mcc: 5200, amount: -120000, balance: 5110000, commissionRate: 0 },
    { id: 'd4', time: sec(env, k, '10:05'), description: 'Переказ на картку', mcc: 4829, amount: -30000, balance: 5079400, commissionRate: 600 },
  ];
  c.connectMono();
  c.importBank_(env.ss);
  const ad = id => (c.readJournal_(env.ss).find(o => o.bank && o.bank[0] === id) || { bank: [] }).bank[5];
  eq(['d1', 'd2', 'd3', 'd4', 'd4#fee'].map(ad), [1600, 2300, 1100, 800, 794]);
});

t('B-29: імпорт за період: вікна назад, ліміт на час операції й через межу вікон; повтор виправляє AD у вже наявних рядках', () => {
  const env = monoSetup([], acc(5235000)), c = env.ctx, k = n => c.addDays_(day(env, 0), -n);
  env.state.items = [
    { id: 'h1', time: sec(env, k(65), '12:00'), description: 'TECHNOMIX', mcc: 5732, amount: -40000, balance: 3310000 },
    { id: 'h2', time: sec(env, k(50), '12:00'), description: 'Від: Олена Коваленко', mcc: 4829, amount: 100000, balance: 3410000 },
    { id: 'h3', time: sec(env, k(35), '12:00'), description: 'HOMEMAX', mcc: 5200, amount: -60000, balance: 5350000 },
    { id: 'h4', time: sec(env, k(10), '12:00'), description: 'PETHOUSE', mcc: 5995, amount: -90000, balance: 5260000 },
    { id: 'h5', time: sec(env, k(2), '09:00'), description: 'MEBLIMAX', mcc: 5712, amount: -25000, balance: 5235000 },
  ];
  c.connectMono();
  const j = env.ss.getSheetByName('Журнал'), ad = id => (c.readJournal_(env.ss).find(o => o.bank && o.bank[0] === id) || { bank: [] }).bank[5];
  env.opts.promptText = ['3'];
  c.monoPeriodNow(); c.mbsPeriod(); c.mbsPeriod();
  assert.strictEqual(env.userProps.getProperty('period_job'), null, 'усі вікна');
  eq(['h1', 'h2', 'h3', 'h4', 'h5'].map(ad), [3100, 4100, 3500, 2600, 2350]);
  // рядок з AD, записаним старим кодом (банк мінус нинішній ліміт): повтор імпорту виправляє
  const row = c.readJournal_(env.ss).find(o => o.bank && o.bank[0] === 'h1').row;
  j.getRange(row, 30).setValue(-16900);
  env.opts.promptText = ['3'];
  c.monoPeriodNow(); c.mbsPeriod(); c.mbsPeriod();
  assert.strictEqual(ad('h1'), 3100);
});

/* ---------- крок 49 ---------- */

t('крок 49 на старій таблиці: «Прогноз» (K) з «✎», «Усі» на «charts_mob», «Шаблон: версія»; звіт', () => {
  const env = setup(), c = env.ctx, ss = env.ss, j = ss.getSheetByName('Журнал'), dp = env.docProps, set = ss.getSheetByName('Налаштування');
  const step = K(c, 'STEPS').find(x => x.v === 49);
  assert.ok(step, 'крок 49 є'); assert.ok(K(c, 'schemaLast_()') >= 49);
  const f = K(c, 'journalFormulas_()')[K(c, 'JC.forecast')];                                    // K до 0.5.21: «💡» лише для «схоже, вже сплачено»
  const f0 = f.replace('IF(M{r}=1,IF(LEFT(Z{r},5)="схоже","💡 "&Z{r},IF(OR(LEFT(Z{r},1)="✎",LEFT(Z{r},1)="◔"),Z{r},"")),"")', 'IF(AND(M{r}=1,LEFT(Z{r},5)="схоже"),"💡 "&Z{r},"")');
  assert.ok(f0 !== f, 'стара формула K');
  j.getRange('K5').setFormula(c.rowF_(f0, 5)); j.getRange('K3004').setFormula(c.rowF_(f0, 3004));
  ss.getSheetByName('charts_mob').getRange(19 + K(c, 'CH_HOLES'), 7).setFormula('=="Усі"');
  set.getRange('B9').setValue('0.2.0'); dp.deleteProperty('set_version');
  // AD, записаний до 0.5.21: банк мінус нинішній ліміт (50 000), хоча до зміни ліміт був 30 000; свої: 1 600, 2 300 | 1 100, 800
  const ms = (d, h) => env.Utilities.parseDate(day(env, d) + ' ' + h + ':00:00', TZ, 'yyyy-MM-dd HH:mm:ss').getTime();
  const old = [['z1', -6, -400, -18400], ['z2', -5, 700, -17700], ['z3', -3, -1200, 1100], ['z4', -2, -300, 800]];
  j.getRange('A6:E9').setValues(old.map(x => [D(env, day(env, x[1])), Math.abs(x[2]), x[2] > 0 ? 'Зарплата' : 'Продукти', 'TECHNOMIX', '✅ факт']));
  j.getRange('Y6:AE9').setValues(old.map(x => [x[0], 'TECHNOMIX', x[2], 5732, '', x[3], ms(x[1], '12')]));
  dp.setProperty('schema_v', '48');
  assert.strictEqual(step.done(ss), false);
  assert.strictEqual(c.schemaTick_(ss), true);
  assert.strictEqual(Number(dp.getProperty('schema_v')), K(c, 'schemaLast_()')); assert.strictEqual(step.done(ss), true);
  assert.strictEqual(j.getRange('K5').getFormula(), c.rowF_(f, 5)); assert.strictEqual(j.getRange('K3004').getFormula(), c.rowF_(f, 3004));
  assert.strictEqual(set.getRange('B9').getValue(), K(c, 'TEMPLATE_VERSION'));
  const ad = id => c.readJournal_(ss).find(o => o.bank && o.bank[0] === id).bank[5];
  eq(['z1', 'z2', 'z3', 'z4'].map(ad), [1600, 2300, 1100, 800], 'AD старих рядків: ліміт на час операції');
  const rep = JSON.parse(dp.getProperty('schema_last') || '{}'), lines = JSON.stringify((rep.steps || []).filter(x => x.v === 49));
  assert.ok(/✎ ваша сума на цей місяць/.test(lines) && /«Усі» без #ERROR!/.test(lines) && /Шаблон: версія/.test(lines), lines);
  assert.ok(lines.indexOf('(AD): у старих рядках виправлено зсув на зміни кредитного ліміту (' + c.dd_(day(env, -3)) + ' +20 000 ₴), рядків: 2.') >= 0, lines);
  eq(JSON.parse(JSON.stringify(c.adLimitFix_(ss))), { n: 0, jumps: [] }, 'вдруге нічого');
});

console.log(n + ' tests passed');
