// Блок 5.6 (0.5.21): бюджети. Тижні бюджету разом = бюджет мінус витрачене (як «лишилось» у «Стані»), шапка «Регулярних» «🛒 Бюджети»
// з чернетками з банку, «Місяці»: план категорії лише з місяця старту обліку чи «З» бюджету. Дані вигадані.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock');
const K = (c, s) => vm.runInContext(s, c);
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const TZ = 'Europe/Kiev', FACT = '✅ факт', DRAFT = '🏦 чернетка', REG = '🔁 план регулярний';

function setup() {
  const env = makeEnv({});
  env.ss.insertSheet('Аркуш1');
  env.ctx.setupTemplate();
  return env;
}
const rule = o => Object.assign({ i: 0, name: 'Їжа тест', cat: 'Продукти', amt: 9300, day: 1, per: 'щомісяця', from: '', to: '', who: '', on: true, kind: 'бюджет на місяць',
  debt: false, budget: true, flexSet: '' }, o);
const fact = (key, v) => ({ key: key, c: 'Продукти', e: FACT, m: 0, o: v, b: v, g: '', kind: 'основна картка', bank: ['', '', '', '', '', ''] });
const draft = (key, v) => ({ key: key, c: 'Продукти', e: DRAFT, m: 2, o: 0, b: v, g: '', kind: 'основна картка', bank: ['x', 'АТБ', -v, 5411, '', ''] });
const day = (env, d) => env.Utilities.formatDate(new Date(Date.now() + (d || 0) * 86400000), TZ, 'yyyy-MM-dd');
const D = (env, k) => env.Utilities.parseDate(k, TZ, 'yyyy-MM-dd');

t('B-22: тижні бюджету цього місяця разом = бюджет мінус витрачене, як «лишилось» у «Стані» (без обмеження нормою); неповний місяць і наступні як і раніше', () => {
  const c = setup().ctx, spent = [fact('2026-12-01', 1700), draft('2026-12-03', 400), fact('2026-11-26', 3100)];
  const w = c.budWanted_([rule()], spent, '2026-12-09', '2027-01-31');
  const dec = w.filter(x => x.date < '2027-01-01'), jan = w.filter(x => x.date >= '2027-01-01');
  const sum = a => a.reduce((s, x) => s + x.amount, 0);
  assert.strictEqual(sum(dec), 7200, '9 300 − 1 700 − 400 з банку (раніше норма на 23 дні: 6 900)');
  assert.strictEqual(JSON.stringify(dec.map(x => [x.date, x.amount])), JSON.stringify([['2026-12-09', 1565], ['2026-12-14', 2191], ['2026-12-21', 2191], ['2026-12-28', 1253]]));
  assert.ok(c.regBudgetText_(rule(), spent, '2026-12-09').indexOf('лишилось 7 200 ₴ з 9 300 ₴') >= 0, 'те саме «лишилось», що й у тижнях');
  assert.strictEqual(sum(jan), 9300, 'наступний місяць повністю');
  // останній день місяця: весь залишок
  assert.strictEqual(JSON.stringify(c.budWanted_([rule()], spent, '2026-12-31', '2026-12-31').map(x => [x.date, x.amount])), JSON.stringify([['2026-12-31', 7200]]));
  // бюджет з 15-го (неповний місяць): пропорційно дням, як і раніше
  assert.strictEqual(sum(c.budWanted_([rule({ from: '2026-12-15' })], spent, '2026-12-09', '2026-12-31')), 5100, '9 300 × 17 / 31');
  // понад бюджет: планів немає
  assert.strictEqual(c.budWanted_([rule({ amt: 2000 })], spent, '2026-12-09', '2026-12-31').length, 0);
});

t('B-21: шапка «Регулярних» «🛒 Бюджети»: витрачене за тиждень і місяць з чернетками з банку (службові AJ, AK)', () => {
  const env = setup(), c = env.ctx, reg = env.ss.getSheetByName('Регулярні');
  const f = c.regRowF_(7);
  ['wk', 'mo'].forEach(k => {
    assert.ok(f[k].indexOf("SUMIFS('Журнал'!$O$5:$O$3004,'Журнал'!$C$5:$C$3004,$B7") >= 0, k + ': факти: ' + f[k]);
    assert.ok(f[k].indexOf("+SUMIFS('Журнал'!$B$5:$B$3004,'Журнал'!$C$5:$C$3004,$B7") >= 0 && f[k].indexOf(",'Журнал'!$E$5:$E$3004,\"🏦 чернетка\")") >= 0, k + ': чернетки: ' + f[k]);
  });
  assert.ok(/TODAY\(\)-WEEKDAY\(TODAY\(\),2\)\+1/.test(f.wk) && /EOMONTH\(TODAY\(\),-1\)\+1/.test(f.mo));
  assert.strictEqual(c.regBudSpentOk_(env.ss), true, 'нова таблиця одразу з чернетками');
  reg.getRange('AJ5:AK54').setFormulas(Array.from({ length: 50 }, () => ['=0', '=0']));
  assert.strictEqual(c.regBudSpentOk_(env.ss), false);
  assert.strictEqual(c.regBudSpentFix_(env.ss), true);
  assert.strictEqual(reg.getRange('AJ30').getFormula(), c.regRowF_(30).wk);
  assert.strictEqual(reg.getRange('AK54').getFormula(), c.regRowF_(54).mo);
});

t('B-23: «Місяці»: план категорії лише з місяця «Старту обліку» і з місяця «З» бюджету на «Регулярних» (раніше 0)', () => {
  const env = setup(), c = env.ctx, m = env.ss.getSheetByName('Місяці');
  const f = c.monthsPlanF_(9, 7, 'E$5');
  assert.ok(f.indexOf("MINIFS('Регулярні'!$F$5:$F$54,'Регулярні'!$B$5:$B$54,$A9,'Регулярні'!$K$5:$K$54,\"бюджет на місяць\",'Регулярні'!$I$5:$I$54,\"так\")") >= 0, f);
  assert.ok(f.indexOf("DATE(YEAR('Налаштування'!$B$4),MONTH('Налаштування'!$B$4),1)") >= 0, f);
  assert.ok(f.indexOf("IF(E$5<MAX(") >= 0 && /,0,N\('Довідник'!\$F\$7\)\),0\)\)$/.test(f), f);
  assert.strictEqual(m.getRange('D7').getFormula(), c.monthsPlanF_(7, 5, 'E$5'), 'нова таблиця: січень, перша категорія');
  assert.strictEqual(m.getRange('AK86').getFormula(), c.monthsPlanF_(86, 84, 'AL$5'), 'грудень, остання категорія');
  assert.strictEqual(c.monthsPlanOk_(env.ss), true);
  m.getRange('D7').setValue("=N('Довідник'!$F$5)");
  assert.strictEqual(c.monthsPlanOk_(env.ss), false);
  assert.strictEqual(c.monthsPlanFix_(env.ss), true);
  assert.strictEqual(m.getRange('D7').getFormula(), c.monthsPlanF_(7, 5, 'E$5'));
  assert.ok(String(m.getRange('E7').getFormula()).indexOf('SUMIFS(') >= 0, 'факт не чіпали');
});

t('крок 48 на старій таблиці: службові AJ, AK «Регулярних» і план на «Місяцях» нинішніми формулами; тижні бюджету разом = бюджет мінус витрачене', () => {
  const env = setup(), c = env.ctx, ss = env.ss, reg = ss.getSheetByName('Регулярні'), j = ss.getSheetByName('Журнал'), dp = env.docProps;
  const k = day(env, 0), m0 = k.slice(0, 7) + '-01';
  const i = reg.getRange('A5:A54').getValues().findIndex(r => !r[0]);
  reg.getRange(5 + i, 1, 1, 11).setValues([['Їжа тест', 'Продукти', 9300, 1, 'щомісяця', D(env, m0), '', '', 'так', '', 'бюджет на місяць']]);
  j.getRange('A5:E5').setValues([[D(env, k), 1700, 'Продукти', 'АТБ', FACT]]);
  j.getRange('A6:E6').setValues([[D(env, k), 400, 'Продукти', 'АТБ · ⏳ в обробці', DRAFT]]);
  j.getRange('Y6:AA6').setValues([['b6', 'АТБ', -400]]);
  reg.getRange('AJ5:AK54').setFormulas(Array.from({ length: 50 }, () => ['=0', '=0']));
  ss.getSheetByName('Місяці').getRange('D7').setValue("=N('Довідник'!$F$5)");
  dp.setProperty('schema_v', '47');
  const step = K(c, 'STEPS').find(x => x.v === 48);
  assert.ok(step, 'крок 48 є'); assert.strictEqual(step.done(ss), false);
  assert.strictEqual(c.schemaTick_(ss), true);
  assert.ok(Number(dp.getProperty('schema_v')) >= 48); assert.strictEqual(step.done(ss), true);
  assert.strictEqual(reg.getRange('AJ5').getFormula(), c.regRowF_(5).wk);
  assert.strictEqual(ss.getSheetByName('Місяці').getRange('D7').getFormula(), c.monthsPlanF_(7, 5, 'E$5'));
  const weeks = c.readJournal_(ss).filter(o => o.e === REG && o.d.indexOf('[Бюджет] Їжа тест: тиждень з ') === 0 && o.key.slice(0, 7) === k.slice(0, 7));
  assert.strictEqual(weeks.reduce((s, o) => s + Number(o.b), 0), 9300 - 1700 - 400, 'тижні цього місяця разом');
  const rep = JSON.parse(dp.getProperty('schema_last') || '{}'), lines = JSON.stringify((rep.steps || []).filter(x => x.v === 48));
  assert.ok(/шапка «🛒 Бюджети»/.test(lines) && /план категорії з місяця/.test(lines) && /Тижневі плани бюджетів \(1\) перераховано/.test(lines), lines);
});

console.log(n + ' tests passed');
