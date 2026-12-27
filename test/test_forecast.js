// Період «моїх» від зарплати до зарплати (версія 34), «↔ Можна переносити» й порада, тижневі бюджети, «коли увійдете в ліміт» (версія 35).
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock');
const K = (c, x) => vm.runInContext(x, c);
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const tz = 'Europe/Kiev';

function setup() {
  const env = makeEnv();
  env.ss.insertSheet('Аркуш1');
  env.ctx.setupTemplate();
  return env;
}
const dict = { 'Розваги': ['Витрати', '🎉 Розваги й подарунки'], 'Продукти': ['Витрати', '🍎 Їжа'], 'Заплати собі': ['Заощадження', '💰 Заощадження'],
  'Комуналка': ['Витрати', '🏠 Дім'], 'Повернення боргу': ['Борги', '💳 Борги'], 'Кредит / розстрочка': ['Борги', '💳 Борги'], 'Благодійність': ['Витрати', '🤝 Благодійність'] };
const rule = o => Object.assign({ i: 0, name: 'Розваги', cat: 'Розваги', amt: 2500, day: 5, per: 'щомісяця', from: '', to: '', who: '', on: true, kind: 'платіж', debt: false,
  budget: false, flexSet: '' }, o);
// план у журналі: як readJournal_ (aj: ключ періоду, ai: зміна «моїх»)
const P = (key, b, c, d, aj, o) => Object.assign({ row: 0, m: 1, key: key, b: b, c: c, d: d || '', e: '🔁 план регулярний', i: 'Витрати', r: '', ai: -b, aj: aj, s: 0, t: 0 }, o || {});
const R = '[Регулярний] ';

t('гнучкість: «так» / «ні» на «Регулярних» важливіші; порожньо: позика «я винен», заощадження, розваги, благодійність так; кредити, бюджети, продукти ні', () => {
  const c = setup().ctx;
  assert.strictEqual(c.regFlex_(rule(), dict), true, 'розваги');
  assert.strictEqual(c.regFlex_(rule({ cat: 'Продукти' }), dict), false, 'продукти');
  assert.strictEqual(c.regFlex_(rule({ cat: 'Продукти', flexSet: 'так' }), dict), true, 'ваше «так»');
  assert.strictEqual(c.regFlex_(rule({ flexSet: 'ні' }), dict), false, 'ваше «ні»');
  assert.strictEqual(c.regFlex_(rule({ cat: 'Заплати собі' }), dict), true, 'заощадження');
  assert.strictEqual(c.regFlex_(rule({ cat: 'Благодійність' }), dict), true, 'благодійність');
  assert.strictEqual(c.regFlex_(rule({ cat: 'Повернення боргу', kind: 'позика: я винен', debt: true }), dict), true, 'борг людині');
  assert.strictEqual(c.regFlex_(rule({ cat: 'Повернення боргу' }), dict), true, 'борг людині звичайним платежем');
  assert.strictEqual(c.regFlex_(rule({ cat: 'Кредит / розстрочка', kind: 'частинами', debt: true }), dict), false, 'частинами');
  assert.strictEqual(c.regFlex_(rule({ cat: 'Продукти', kind: 'бюджет на місяць', budget: true }), dict), false, 'бюджет');
  const f = c.planFlexFn_([rule(), rule({ i: 1, name: 'Комуналка', cat: 'Комуналка' })], dict);
  assert.strictEqual(f(P('2026-12-05', 2500, 'Розваги', R + 'Розваги: 12.2026')), true);
  assert.strictEqual(f(P('2026-12-10', 7000, 'Комуналка', R + 'Комуналка: 12.2026')), false);
  assert.strictEqual(f(P('2026-12-10', 700, 'Розваги', R + 'Невідоме: 12.2026')), false, 'правила немає');
  assert.strictEqual(f(P('2026-12-10', 3000, 'Розваги', '')), true, 'ваш разовий план');
  assert.strictEqual(f(P('2026-12-10', 3000, 'Кредит / розстрочка', '', '', { i: 'Борги' })), false, 'разовий борг: ні');
  assert.strictEqual(f(P('2026-12-10', 3000, 'Продукти', '[Бюджет] Продукти: тиждень з 07.12')), false, 'бюджет тижнями');
  assert.strictEqual(f(P('2026-12-10', 3000, 'Зарплата', '', '', { i: 'Надходження', r: 'надходження', ai: 3000 })), false, 'надходження');
});

t('що перенести: період у мінусі, наступний у плюсі; найменший план, що покриває сам, інакше найбільші; наступний лишається в плюсі', () => {
  const c = setup().ctx, A = '2026-11-30', B = '2026-12-15', C = '2026-12-30';
  const base = [P(A, 20000, 'Зарплата', R + 'Зарплата: 11.2026', A, { i: 'Надходження', r: 'надходження', ai: 20000 }), P('2026-12-01', 1000, 'Заплати собі', R + 'Собі: 12.2026', A),
    P('2026-12-05', 6000, 'Повернення боргу', R + 'Борг другу: 12.2026', A), P('2026-12-05', 11600, 'Продукти', R + 'Продукти: 12.2026', A),
    P('2026-12-05', 2500, 'Розваги', R + 'Розваги: 12.2026', A), P('2026-12-10', 9400, 'Комуналка', R + 'Комуналка: 12.2026', A),
    P(B, 20000, 'Зарплата', R + 'Аванс: 12.2026', B, { i: 'Надходження', r: 'надходження', ai: 20000 }), P('2026-12-18', 500, 'Підписки', R + 'Підписки: 12.2026', B),
    P(C, 20000, 'Зарплата', R + 'Зарплата: 12.2026', C, { i: 'Надходження', r: 'надходження', ai: 20000 }),
    // факти минулого періоду (у мінусі, але планів у ньому вже немає: не чіпаємо)
    { row: 0, m: 0, key: '2026-11-25', b: 30000, c: 'Техніка', d: '', e: '✅ факт', i: 'Витрати', ai: 0, aj: '2026-11-15', s: 0, t: 30000 }];
  const rules = [rule({ name: 'Розваги' }), rule({ name: 'Собі', cat: 'Заплати собі' }), rule({ name: 'Борг другу', cat: 'Повернення боргу', kind: 'позика: я винен', debt: true }),
    rule({ name: 'Продукти', cat: 'Продукти' }), rule({ name: 'Комуналка', cat: 'Комуналка' })];
  const flex = c.planFlexFn_(rules, dict);
  // −10 500 до 14.12: жоден сам не покриває, тож найбільші: 6 000 + 2 500 + 1 000, усе одно бракує 1 000
  let mv = c.periodMoves_(base, '2026-11-29', flex, tz);
  assert.strictEqual(mv.periods.length, 1);
  assert.strictEqual(mv.periods[0].key, A); assert.strictEqual(mv.periods[0].to, B); assert.strictEqual(mv.periods[0].need, 10500);
  assert.strictEqual(JSON.stringify(mv.periods[0].items.map(o => o.b)), JSON.stringify([6000, 2500, 1000]));
  assert.strictEqual(c.forecastAdviceText_(mv), '↔ Перенеси на 15.12: Борг другу 6 000, Розваги 2 500, Собі 1 000 (усе одно бракує 1 000 ₴)');
  // мінус 2 000 (продукти менші): найменший, що покриває сам: «Розваги» 2 500, не 6 000
  const small = base.map(o => (o.c === 'Продукти' ? Object.assign({}, o, { b: 3500, ai: -3500 }) : o));
  mv = c.periodMoves_(small, '2026-11-29', flex, tz);
  assert.strictEqual(JSON.stringify(mv.periods[0].items.map(o => o.c)), JSON.stringify(['Розваги']));
  assert.strictEqual(mv.moves.length, 1); assert.strictEqual(mv.moves[0].to, B);
  // наступний період майже порожній (вільно 3 000): 6 000 туди не вміститься
  const tight = base.map(o => (o.key === '2026-12-18' ? Object.assign({}, o, { b: 17000, ai: -17000 }) : o));
  mv = c.periodMoves_(tight, '2026-11-29', flex, tz);
  assert.strictEqual(JSON.stringify(mv.periods[0].items.map(o => o.b)), JSON.stringify([2500]), 'лише те, що вміщується');
  // нічого гнучкого: порада підказує позначку
  mv = c.periodMoves_(base, '2026-11-29', () => false, tz);
  assert.ok(/Переносити нічого: позначте плани «Можна переносити» на аркуші «Регулярні»/.test(c.forecastAdviceText_(mv)), c.forecastAdviceText_(mv));
  // усе в плюсі: поради немає
  assert.strictEqual(c.forecastAdviceText_(c.periodMoves_(base.filter(o => o.c !== 'Продукти' && o.c !== 'Комуналка'), '2026-11-29', flex, tz)), '');
  // Telegram: коли увійдете в ліміт, до зарплати 15.12, що перенести
  const jv = [20000, 19000, 13000, 1400, -1100, -10500, 20000, 19500, 20000];
  const rows = base.map((o, i) => (i < jv.length ? Object.assign({}, o, { j: jv[i] }) : o));
  const al = c.planLimitAlert_(rows, '2026-11-29', true, flex, tz);
  assert.ok(/За планом «мої» закінчаться<\/b> через 6 дн\., 05\.12 \(«Розваги» 2 500 ₴\): до 15\.12 \(надходження 20 000 ₴\) з ліміту до 10 500 ₴\./.test(al), al);
  assert.ok(/↔ Можна перенести на 15\.12: «Борг другу» 6 000 ₴; «Розваги» 2 500 ₴; «Собі» 1 000 ₴ \(усе одно бракує 1 000 ₴\)\./.test(al), al);
  assert.strictEqual(c.planLimitAlert_(rows, '2026-11-29', true, null, tz).indexOf('↔'), -1, 'без flex: без поради');
  // знімок для радника: період і вхід у ліміт (текст лишається текстом)
  assert.strictEqual(c.advVal_('Продукти', 'Вхід у ліміт: категорія', tz), 'Продукти');
  assert.strictEqual(c.advVal_(-10500, 'Вхід у ліміт: на кінець періоду', tz), '−10 500 грн');
});

t('бюджет на місяць тижнями: залишок цього місяця (мінус витрачене, і з банку) з сьогодні по тижнях з понеділка; далі повний; кілька бюджетів категорії ділять витрачене', () => {
  const c = setup().ctx;
  const b = rule({ name: 'Продукти на місяць', cat: 'Продукти', amt: 12400, kind: 'бюджет на місяць', budget: true });
  const spent = [{ key: '2026-12-01', c: 'Продукти', e: '✅ факт', m: 0, o: 1000, b: 1000, g: '', kind: 'основна картка' },
    { key: '2026-12-02', c: 'Продукти', e: '🏦 чернетка', m: 2, o: 0, b: 400, g: '', bank: ['x', '', -400, '', '', ''], kind: 'основна картка' },
    { key: '2026-12-02', c: 'Продукти', e: '🔁 план регулярний', m: 1, o: 0, b: 999, g: '', kind: 'основна картка', d: '[Бюджет] Продукти на місяць: тиждень з 01.12' },
    { key: '2026-11-20', c: 'Продукти', e: '✅ факт', m: 0, o: 5000, b: 5000, g: '', kind: 'основна картка' }];
  const w = c.budWanted_([b], spent, '2026-12-02', '2027-01-31');
  const dec = w.filter(x => x.date < '2027-01-01'), jan = w.filter(x => x.date >= '2027-01-01');
  assert.strictEqual(JSON.stringify(dec.map(x => [x.date, x.amount])), JSON.stringify([['2026-12-02', 1833], ['2026-12-07', 2567], ['2026-12-14', 2567], ['2026-12-21', 2567], ['2026-12-28', 1466]]),
    JSON.stringify(dec));
  assert.strictEqual(dec.reduce((a, x) => a + x.amount, 0), 11000, '12 400 мінус 1 000 і 400 з банку; план і листопад не рахуються');
  assert.strictEqual(dec[0].key, '[Бюджет] Продукти на місяць: тиждень з 01.12', 'тиждень цього місяця: ключ стабільний, поки тиждень іде');
  assert.strictEqual(dec[1].key, '[Бюджет] Продукти на місяць: тиждень з 07.12');
  assert.strictEqual(jan.reduce((a, x) => a + x.amount, 0), 12400, 'наступний місяць повністю');
  assert.strictEqual(jan[0].date, '2027-01-01'); assert.strictEqual(jan[0].key, '[Бюджет] Продукти на місяць: тиждень з 01.01');
  assert.ok(w.every(x => x.cat === 'Продукти' && x.amount >= 1));
  // недовитратили: версія 0.5.21 (B-22, ваш варіант 1): на останні два дні весь залишок, як «лишилось» у «Стані» (раніше норма 12 400 × 2 / 31 = 800)
  const late = c.budWanted_([b], [], '2026-12-30', '2026-12-31');
  assert.strictEqual(JSON.stringify(late.map(x => [x.date, x.amount])), JSON.stringify([['2026-12-30', 12400]]), JSON.stringify(late));
  // два бюджети однієї категорії: витрачене навпіл за сумами
  const w2 = c.budWanted_([b, rule({ i: 1, name: 'Ще продукти', cat: 'Продукти', amt: 12400, kind: 'бюджет на місяць', budget: true })], spent, '2026-12-02', '2026-12-31');
  assert.strictEqual(w2.filter(x => /Ще продукти/.test(x.key)).reduce((a, x) => a + x.amount, 0), 11700);
  // витратили понад бюджет: планів цього місяця немає; «до» минуло, «ні»: теж
  assert.strictEqual(c.budWanted_([rule(Object.assign({}, b, { amt: 1200 }))], spent, '2026-12-02', '2026-12-31').length, 0);
  assert.strictEqual(c.budWanted_([Object.assign({}, b, { on: false })], spent, '2026-12-02', '2026-12-31').length, 0);
  assert.strictEqual(c.budWanted_([Object.assign({}, b, { to: '2026-12-01' })], spent, '2026-12-02', '2026-12-31').length, 0);
  assert.strictEqual(c.budWanted_([rule()], spent, '2026-12-02', '2026-12-31').length, 0, 'платіж: не бюджет');
});

t('у таблиці: бюджет тижневими планами в журналі (не платіж: не в «сьогодні за планом» і календарі), минулі прибираються; «↔ Можна переносити» їде з рядком; порада на «Регулярних»', () => {
  const env = setup(), c = env.ctx, r = env.ss.getSheetByName('Регулярні'), j = env.ss.getSheetByName('Журнал');
  const today = env.Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd'), Pd = k => env.Utilities.parseDate(k, tz, 'yyyy-MM-dd');
  assert.strictEqual(r.getRange('V4').getValue(), '↔ Можна переносити');
  assert.ok(r.getRange('V5').getDataValidation().reject, 'список «так» / «ні»');
  assert.strictEqual(r.getRange('AQ4').getValue(), 'Порада: план (коментар)');
  const free = 5 + r.getRange('A5:A54').getValues().findIndex(x => !x[0]);
  r.getRange('A' + free + ':K' + free).setValues([['Продукти на місяць', 'Продукти', 9000, 1, 'щомісяця', '', '', '', 'так', '', 'бюджет на місяць']]);
  r.getRange('A' + (free + 1) + ':K' + (free + 1)).setValues([['Кіно', 'Розваги', 800, 20, 'щомісяця', '', '', '', 'так', '', '']]);
  r.getRange('V' + (free + 1)).setValue('ні');
  c.regPlansSync_(env.ss);
  const bud = () => c.readJournal_(env.ss).filter(o => o.d.indexOf('[Бюджет] ') === 0);
  assert.ok(bud().length >= 4, 'тижні до кінця наступного місяця: ' + bud().length);
  assert.ok(bud().every(o => o.e === '🔁 план регулярний' && o.c === 'Продукти' && o.key >= today && Number(o.b) >= 1));
  // «ні» лишилось біля «Кіно» після впорядкування рядків
  const kino = 5 + r.getRange('A5:A54').getValues().findIndex(x => x[0] === 'Кіно');
  assert.strictEqual(r.getRange('V' + kino).getValue(), 'ні');
  const rules = c.regList_(env.ss);
  assert.strictEqual(rules.find(x => x.name === 'Кіно').flexSet, 'ні');
  // минулий тижневий план прибирається при наступному оновленні
  const first = bud()[0];
  j.getRange(first.row, 1).setValue(Pd(c.addDays_(today, -3)));
  c.regPlansSync_(env.ss);
  assert.ok(!bud().some(o => o.key < today), 'минулий прибрано');
  // не платіж: немає в «Сьогодні/завтра за планом» і в календарі
  const soon = bud().find(o => o.key === today || o.key === c.addDays_(today, 1));
  if (soon) {
    const m = c.buildMorning_(env.ss, {});
    assert.ok(!/Сьогодні\/завтра за планом:[^\n]*Продукти/.test(m.text), m.text);
  }
  assert.ok(!Object.keys(c.calWanted_(env.ss, today).want).some(k => bud().some(o => 'P|' + o.ord === k)));
  // порада: період у мінусі, наступний у плюсі (значення формул ставимо самі: мок їх не рахує)
  const put = (row, vals) => Object.keys(vals).forEach(col => j.put(row, env.colNum(col), vals[col], j.cell(row, env.colNum(col)).f));
  const rows = c.readJournal_(env.ss), free2 = rows.filter(o => o.blank).map(o => o.row);
  const d1 = c.addDays_(today, 2), d2 = c.addDays_(today, 10);
  j.getRange(free2[0], 1, 1, 5).setValues([[Pd(d1), 5000, 'Розваги', '[Регулярний] Концерт: ' + d1.slice(5, 7) + '.' + d1.slice(0, 4), '🔁 план регулярний']]);
  j.getRange(free2[1], 1, 1, 5).setValues([[Pd(d2), 30000, 'Зарплата', '[Регулярний] Зарплата: ' + d2.slice(5, 7) + '.' + d2.slice(0, 4), '🔁 план регулярний']]);
  const rows2 = c.readJournal_(env.ss).map(o => {
    if (o.row === free2[0]) return Object.assign(o, { m: 1, ai: -5000, aj: Pd(today), s: 0, t: 0 });
    if (o.row === free2[1]) return Object.assign(o, { m: 1, ai: 30000, aj: Pd(d2), r: 'надходження', i: 'Надходження', s: 0, t: 0 });
    return Object.assign(o, { aj: '', ai: 0 });
  });
  rows2.push({ row: 0, m: 0, key: today, b: 1000, c: 'Кава та перекуси', d: '', e: '✅ факт', i: 'Витрати', ai: 0, aj: Pd(today), s: 0, t: 1000 });
  free; r.getRange('A' + (free + 2) + ':I' + (free + 2)).setValues([['Концерт', 'Розваги', 5000, 1, 'щомісяця', '', '', '', 'так']]);
  const mv = c.forecastAdviceSync_(env.ss, c.regList_(env.ss), rows2, today);
  assert.strictEqual(mv.moves.length, 1);
  assert.strictEqual(r.getRange('AQ5').getValue(), '[Регулярний] Концерт: ' + d1.slice(5, 7) + '.' + d1.slice(0, 4));
  assert.strictEqual(r.getRange('AR5').getValue(), '↔ можна на ' + c.dd_(d2));
  assert.strictEqual(r.getRange('AQ2').getValue(), '↔ Перенеси на ' + c.dd_(d2) + ': Концерт 5 000 (усе одно бракує 1 000 ₴)', 'мінус 6 000: кава 1 000 і концерт 5 000');
  assert.ok(/VLOOKUP\(D5,'Регулярні'!\$AQ\$5:\$AR\$54,2,FALSE\)/.test(j.getRange('K5').getFormula()), 'журнал бере пораду за коментарем плану');
});

t('журнал і «Дні»: період AJ від зарплати (сума D5, категорія E5, не ФОП), «мої» U і J по періоду, вхід у ліміт AK; «Прогноз» з ▶, «кінець періоду», ⛔ з «Днів» раз на день; червона лише K', () => {
  const env = setup(), j = env.ss.getSheetByName('Журнал'), days = env.ss.getSheetByName('Дні'), c = env.ctx;
  const aj = j.getRange('AJ5').getFormula(), u = j.getRange('U5').getFormula(), k = j.getRange('K5').getFormula(), ak = j.getRange('AK5').getFormula();
  // версія 0.5.28 (B-38): спершу «план з минулою датою (не зарплата, що відкриває період): нинішній період з «Головного»», далі як було
  assert.ok(/^=IF\(OR\(A5="",B5=""\),"",IFERROR\(IF\(AND\(AND\(M5=1,A5<TODAY\(\)\),NOT\(AND\(N\('Налаштування'!\$D\$5\)>0,R5="надходження",N\(B5\)>=N\('Налаштування'!\$D\$5\),AG5<>"рахунок ФОП",OR\('Налаштування'!\$E\$5="",C5='Налаштування'!\$E\$5\)\)\)\),INDEX\('Головне'!\$B\$1:\$B\$150,MATCH\("Період «моїх»: ключ",'Головне'!\$A\$1:\$A\$150,0\)\),1\/0\),IF\(N\('Налаштування'!\$D\$5\)>0,IF\(MAXIFS\('Журнал'!\$A\$5:\$A\$3004,'Журнал'!\$R\$5:\$R\$3004,"надходження"/.test(aj), aj);
  assert.ok(aj.indexOf('AJ5') < 0, 'AJ не посилається сама на себе');
  assert.ok(/'Журнал'!\$AG\$5:\$AG\$3004,"<>рахунок ФОП",'Журнал'!\$C\$5:\$C\$3004,IF\('Налаштування'!\$E\$5="","\*",'Налаштування'!\$E\$5\)/.test(aj) && /,Q5\),Q5\)\)\)$/.test(aj), aj);
  // версія 37: план бачить і плани зарплат, факт лише справжню (план зарплати на сьогодні не обнуляє «мої зараз»)
  assert.ok(/'Журнал'!\$M\$5:\$M\$3004,IF\(M5=1,"<>9","<>1"\)\)/.test(aj), aj);
  assert.ok(/SUMIFS\(\$S\$5:\$S\$3004,\$AJ\$5:\$AJ\$3004,AJ5,\$A\$5:\$A\$3004,"<"&A5\)/.test(u) && !/\$Q\$5:\$Q\$3004,Q5/.test(u), u);
  assert.ok(/^=IF\(ISNUMBER\(J5\),IF\(AND\(J5<0,J5-IF\(M5=1,N\(AI5\),N\(S5\)-N\(T5\)\)>=0\),IF\(AND\(M5=1,A5<TODAY\(\)\),TODAY\(\),A5\),""\),""\)$/.test(ak), ak);   // 0.5.28: прострочений план: сьогодні
  assert.ok(/^=IF\(E5="⏳ чекаємо",.*,IF\(OR\(M5=3,J5="до старту"\),"",TEXTJOIN\(" · ",TRUE,/.test(k) && /"▶ новий період"/.test(k) && /" · попередній "/.test(k) && /"кінець періоду "/.test(k), k);
  assert.ok(/COUNTIFS\(\$A5:\$A\$3004,A5,\$M5:\$M\$3004,1\)=1/.test(k), 'останній план дня');
  assert.ok(/TEXT\(J5,"\+#,##0;""−""#,##0"\)/.test(k), 'знак у «кінець періоду»');
  assert.strictEqual(days.getRange(5, 14).getValue(), 'Доступно з лімітом за планом'); assert.strictEqual(days.getRange(5, 16).getValue(), 'Прогноз дня (для журналу)');
  assert.ok(/SUMIFS\(\$Q\$6:\$Q\$98,/.test(days.getRange('M7').getFormula()) && /"\[Бюджет\] \*"/.test(days.getRange('Q6').getFormula()), 'як зараз: бюджети тижнями не двічі');
  const dI = days.getRange('I6').getFormula(), dP = days.getRange('P6').getFormula(), dO = days.getRange('O6').getFormula();
  assert.ok(/'Журнал'!\$AJ\$5:\$AJ\$3004/.test(dI) && !/'Журнал'!\$Q\$5:\$Q\$3004/.test(dI) && /'Журнал'!\$M\$5:\$M\$3004,"<>1"\)/.test(dI), dI);
  assert.ok(/^=IF\(\$A6="","",IF\(\$N6<0,IF\(AND\(\$A7<>"",N\(\$N7\)<0\),\$O7,\$A6\),""\)\)$/.test(dO), dO);
  assert.ok(/"⛔ бракує "/.test(dP) && /" · до "/.test(dP) && /"закриє надходження "/.test(dP) && /"⚠ на картці з лімітом лишиться "/.test(dP), dP);
  const cf = j.cf.find(x => x.spec.formula === '=LEFT($K5)="⛔"');
  assert.strictEqual(cf.spec.ranges.map(g => g.getA1Notation()).join(), 'K5:K3004', 'червона лише клітинка «Прогнозу»');
  assert.ok(j.cf.some(x => x.spec.formula === '=LEFT($K5)="▶"'));
  assert.ok(/▶ новий період/.test(j.notes.K4) && /⛔ розрив/.test(j.notes.K4), 'легенда в примітці');
  const m = c.mainByLabel_(env.ss);
  assert.ok(c.mainHasLabel_(env.ss, 'Період «моїх»: до') && c.mainHasLabel_(env.ss, 'Вхід у ліміт: дата') && c.mainHasLabel_(env.ss, 'Розрив за планом: з'));
  const mainSh = env.ss.getSheetByName('Головне'), labels = mainSh.getRange('A1:A120').getValues().map(x => x[0]);
  const daysRow = labels.indexOf('Днів до кінця періоду') + 1, perDay = mainSh.getRange(labels.indexOf('Можна на день') + 1, 2).getFormula();
  assert.ok(daysRow > 0 && perDay.indexOf('MAX(1,B' + daysRow + ')') > 0, 'можна на день до зарплати: ' + perDay);
  assert.ok(labels.indexOf('Межа «близько до ліміту»') < labels.indexOf('Період «моїх»: ключ'), 'рядки періоду в кінці: інші на своїх місцях');
  m;
});

t('«Налаштування» E5: категорія зарплати, якщо всі зарплати (від суми D5) однієї категорії; D5 від найбільшої', () => {
  const env = setup(), c = env.ctx, r = env.ss.getSheetByName('Регулярні'), set = env.ss.getSheetByName('Налаштування');
  const free = 5 + r.getRange('A5:A54').getValues().findIndex(x => !x[0]);
  r.getRange('A' + free + ':I' + (free + 1)).setValues([['Аванс', 'Зарплата', 26000, 10, 'щомісяця', '', '', '', 'так'], ['Зарплата', 'Зарплата', 26000, 25, 'щомісяця', '', '', '', 'так']]);
  c.regBdaySync_(env.ss);
  assert.strictEqual(set.getRange('D5').getValue(), 13000); assert.strictEqual(set.getRange('E5').getValue(), 'Зарплата');
  assert.ok(/кожна зарплата починає новий період «моїх»/.test(set.getRange('C5').getValue()));
  r.getRange('B' + (free + 1)).setValue('Дохід ФОП');
  c.regBdaySync_(env.ss);
  assert.strictEqual(set.getRange('E5').getValue(), '', 'різні категорії: будь-яка «мої» від суми D5');
  r.getRange('C' + (free + 1)).setValue(3000);
  c.regBdaySync_(env.ss);
  assert.strictEqual(set.getRange('E5').getValue(), 'Зарплата', 'мала підробітка не зарплата');
});

t('оновлення таблиці версії 33: кроки 34 і 35 (журнал, «Дні», «Головне», шапка, «↔ Можна переносити», «🔔 Сповіщення»); старі кроки лишаються зробленими; ваші «ні» й «так» лишаються', () => {
  const env = setup(), c = env.ctx, j = env.ss.getSheetByName('Журнал'), r = env.ss.getSheetByName('Регулярні'), nt = env.ss.getSheetByName('🔔 Сповіщення');
  const fs = K(c, 'journalFormulas_()');
  // стара таблиця: без AJ, AK; U, J, K як у версії 33; «Дні» без N…P; «Головне» без періоду; «Регулярні» без V; «Сповіщення» без нового рядка
  const old = { U: fs.U.split('$AJ$').join('$Q$').split('AJ{r}').join('Q{r}'), J: fs.J.split('$AJ$').join('$Q$').split('AJ{r}').join('Q{r}'),
    K: '=IF(OR(N(AI{r})>=0,R{r}="відкладення"),"","▲ стара")', AJ: '', AK: '' };
  Object.keys(old).forEach(col => [5, 3004].forEach(row => j.getRange(col + row).setFormula(old[col] ? c.rowF_(old[col], row) : '')));
  env.ss.getSheetByName('Дні').getRange(5, 14, 1, 4).setValues([['', '', '', '']]);
  const main = env.ss.getSheetByName('Головне');
  main.getRange('A1:A120').getValues().forEach((x, i) => { if (/^(Період «моїх»|Вхід у ліміт|Розрив за планом|Наступний період|Фокус|Попередній період|Порада|Днів до кінця періоду)/.test(x[0])) main.getRange(i + 1, 1).setValue(''); });
  r.getRange('V4').setValue('');
  const ntRow = 5 + nt.getRange('G5:G40').getValues().findIndex(x => x[0] === 'm.limitIn');
  nt.getRange(ntRow, 7).setValue('');
  const mRow = 5 + nt.getRange('G5:G40').getValues().findIndex(x => x[0] === 'm.forecast');
  nt.getRange(mRow, 4).setValue('ні');                                                     // ваше «ні» лишається
  K(c, 'NT_CACHE_ = null');
  env.docProps.setProperty('schema_v', '33');
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 34).done(env.ss), false);
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 35).done(env.ss), false);
  [16, 28, 29, 33].forEach(v => assert.strictEqual(K(c, 'STEPS').find(x => x.v === v).done(env.ss), true, 'крок ' + v + ' уже зроблено'));
  assert.strictEqual(c.schemaTick_(env.ss), true);
  assert.strictEqual(env.docProps.getProperty('schema_v'), String(c.schemaLast_()));
  const rep = JSON.parse(env.docProps.getProperty('schema_last'));
  assert.strictEqual(JSON.stringify(rep.steps.map(s => s.v).filter(v => v <= 35)), JSON.stringify([34, 35]));
  ['U', 'J', 'K', 'AJ', 'AK'].forEach(col => [5, 3004].forEach(row => assert.strictEqual(j.getRange(col + row).getFormula(), c.rowF_(fs[col], row), col + row)));
  assert.strictEqual(j.getRange('AJ4').getValue(), 'Період «моїх»: з якої зарплати (службовий)');
  assert.strictEqual(env.ss.getSheetByName('Дні').getRange(5, 16).getValue(), 'Прогноз дня (для журналу)');
  assert.ok(c.mainHasLabel_(env.ss, 'Вхід у ліміт: дата'));
  assert.ok(/Вхід у ліміт: дата/.test(j.getRange('K1').getFormula()));
  assert.strictEqual(r.getRange('V4').getValue(), '↔ Можна переносити');
  const ids = nt.getRange('G5:G40').getValues().map(x => x[0]);
  assert.ok(ids.indexOf('m.limitIn') === ids.indexOf('m.mine') + 1, 'новий рядок одразу після «▲ «Мої» в мінусі»');
  assert.strictEqual(nt.getRange(5 + ids.indexOf('m.forecast'), 4).getValue(), 'ні', 'ваше «ні» лишилось');
  [16, 28, 29, 33, 34, 35].forEach(v => assert.strictEqual(K(c, 'STEPS').find(x => x.v === v).done(env.ss), true, 'крок ' + v));
  assert.ok(rep.steps.find(s => s.v === 34).lines.some(x => /від кожної зарплати до наступної/.test(x)), JSON.stringify(rep.steps[0]));
  assert.ok(rep.steps.find(s => s.v === 35).lines.some(x => /Можна переносити/.test(x)), JSON.stringify(rep.steps[1]));
});

t('план синій усім рядком (A…K): мінус у J червоний на синьому, ▶ і ⚠ ▲ у K на синьому; стара таблиця: крок 36', () => {
  const env = setup(), c = env.ctx, j = env.ss.getSheetByName('Журнал');
  const at = f => j.cf.findIndex(x => x.spec.formula === f), rng = f => j.cf[at(f)].spec.ranges.map(g => g.getA1Notation()).join();
  assert.strictEqual(rng('=$M5=1'), 'A5:K3004');
  assert.ok(at('=($M5=1)*(N($J5)<0)') >= 0 && at('=($M5=1)*(N($J5)<0)') < at('=$M5=1') && rng('=($M5=1)*(N($J5)<0)') === 'J5:J3004', 'мінус плану раніше за синій');
  assert.ok(at('=(LEFT($K5)="▶")*($M5=1)') < at('=LEFT($K5)="▶"') && at('=LEFT($K5)="⛔"') === 0, '▶ плану синій, ⛔ найперше');
  j.cf.filter(x => /^=LEFT\(\$K5\)="[⚠▲]"$/.test(x.spec.formula) && x.spec.ranges[0].getA1Notation() === 'K5:K3004').forEach(x => assert.ok(x.spec.setBackground, x.spec.formula));
  // стара таблиця: правило «план» лише A…H
  const rules = j.getConditionalFormatRules().map(r => (r.getBooleanCondition() && String(r.getBooleanCondition().getCriteriaValues()[0]) === '=$M5=1' ?
    K(c, 'SpreadsheetApp').newConditionalFormatRule().whenFormulaSatisfied('=$M5=1').setBackground('#e8f0fe').setRanges([j.getRange('A5:H3004')]).build() : r));
  j.setConditionalFormatRules(rules);
  env.docProps.setProperty('schema_v', '35');
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 36).done(env.ss), false);
  assert.strictEqual(c.schemaTick_(env.ss), true);
  assert.strictEqual(rng('=$M5=1'), 'A5:K3004');
  assert.strictEqual(j.cf.filter(x => x.spec.formula === '=$M5=1').length, 1, 'без дублів');
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 36).done(env.ss), true);
});

t('версія 37: період відкриває лише зарплата, що прийшла (план зарплати на сьогодні не обнуляє «мої зараз»); шапка «Регулярних» без надходжень у платежах; стара таблиця: крок 37', () => {
  const env = setup(), c = env.ctx, j = env.ss.getSheetByName('Журнал'), r = env.ss.getSheetByName('Регулярні'), main = env.ss.getSheetByName('Головне');
  const mf = l => main.getRange(main.getRange('A1:A150').getValues().findIndex(x => x[0] === l) + 1, 2).getFormula();
  assert.ok(/'Журнал'!\$M\$5:\$M\$3004,"<>1"\)/.test(mf('Період «моїх»: ключ')), 'ключ сьогодні: лише справжня зарплата');
  assert.ok(/MAX\(TODAY\(\),MINIFS\(/.test(mf('Період «моїх»: до')) && /'Журнал'!\$M\$5:\$M\$3004,"<>9"\)/.test(mf('Наступний період: з')), 'зарплата за планом сьогодні: період до сьогодні, наступний з неї');
  const v = k => r.getRange(k, env.colNum('AN')).getFormula();
  [14, 15, 16, 17, 18, 21].forEach(k => assert.ok(/"<>Надходження"/.test(v(k)), 'плитки платежів без надходжень: ' + k + ' ' + v(k)));
  assert.ok(/\$I\$5:\$I\$3004<>"Надходження"/.test(v(19)), v(19));
  assert.ok(/"<>Надходження"\)\+SUMIFS/.test(r.getRange('AL5').getFormula()), '30 днів без надходжень: ' + r.getRange('AL5').getFormula());
  // стара таблиця (версія 36): AJ, «Дні» I, «Головне» й шапка «Регулярних» без нових умов
  const strip = f => f.split(",'Журнал'!$M$5:$M$3004,IF(M5=1,\"<>9\",\"<>1\")").join('');
  j.getRange('AJ5').setFormula(strip(j.getRange('AJ5').getFormula()));
  r.getRange(16, env.colNum('AN')).setFormula('=SUM(1)');
  env.docProps.setProperty('schema_v', '36');
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 37).done(env.ss), false);
  assert.strictEqual(c.schemaTick_(env.ss), true);
  assert.ok(/"<>9"/.test(j.getRange('AJ5').getFormula()) && /"<>Надходження"/.test(v(16)));
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 37).done(env.ss), true);
  const rep = JSON.parse(env.docProps.getProperty('schema_last'));
  assert.ok(rep.steps.find(x => x.v === 37).lines.some(l => /справді прийшла/.test(l)) && rep.steps.find(x => x.v === 37).lines.some(l => /без зарплати/.test(l)));
});

console.log(n + ' tests passed');
