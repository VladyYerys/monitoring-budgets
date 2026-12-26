// «ФОП»: ставки в таблиці, податки кожного ФОП окремо (групи 1, 2, 3), плани податків у журналі, ліміт доходу в Telegram.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock'), kit = require('./perfkit');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };

function setup(opts) {
  const env = makeEnv(opts || {});
  env.ss.insertSheet('Аркуш1');
  env.ctx.setupTemplate();
  env.ctx.modSet_(env.ss, 'fop', true);                              // модуль «🧾 ФОП» (у новій таблиці типово вимкнено)
  return env;
}
const rates = { ep1: 332.8, ep2: 1729.4, ep3: 5, esv: 1902.34, vz12: 864.7, vz3: 1, limit: [0, 1444049, 7211598, 10091049] };
const inc = (key, b, who) => ({ key: key, c: 'Дохід ФОП', e: '✅ факт', m: 0, o: b, b: b, g: who || '' });

t('sheet: 2026 rates row, formulas for income / limit / quarters; one FOP needs no «Хто», several do', () => {
  const env = setup(), f = env.ss.getSheetByName('ФОП');
  assert.strictEqual(JSON.stringify(f.getRange('A6:L6').getValues()[0]), JSON.stringify([2026, 8647, 3328, 332.8, 1729.4, 5, 1902.34, 864.7, 1, 1444049, 7211598, 10091049]));
  assert.ok(/SUMIFS\('Журнал'!\$O\$5:\$O\$3004,'Журнал'!\$C\$5:\$C\$3004,"Дохід ФОП",'Журнал'!\$G\$5:\$G\$3004,\$K14/.test(f.getRange('F14').getFormula()));
  assert.ok(/COUNTA\(\$A\$14:\$A\$18\)<=1,"<>✱"/.test(f.getRange('K14').getFormula()));
  assert.ok(/IF\(IFERROR\(VALUE\(\$B\$14&""\),0\)=3,\$C23\*/.test(f.getRange('D23').getFormula()), f.getRange('D23').getFormula());
  assert.strictEqual(f.getRange('B26').getFormula(), '="IV кв."');
  assert.ok(/DATE\(YEAR\(\$N23\),MONTH\(\$N23\),20\)/.test(f.getRange('I23').getFormula()));
});

t('fopWanted_: group 2 monthly ЄП + ВЗ by the 20th, ЄСВ after the quarter, group 3 from the quarter income 50 days later; paid ones skipped', () => {
  const c = makeEnv().ctx, today = '2026-11-25', horizon = '2026-12-31';
  const fops = [{ name: 'Олена', group: 3, own: null, vz: true, esv: true }, { name: 'Іван', group: 2, own: 1200, vz: true, esv: false }];
  const rows = [inc('2026-08-03', 100000, 'Олена'), inc('2026-09-15', 50000, 'Олена'), inc('2026-10-10', 70000, 'Олена'), inc('2026-09-20', 999, 'Іван')];
  const w = c.fopWanted_(fops, rates, rows, today, horizon, {});
  const by = k => w.find(x => x.key === k);
  assert.strictEqual(by('[ФОП] Іван: ЄП за грудень 2026').amount, 1200);
  assert.strictEqual(by('[ФОП] Іван: ВЗ за грудень 2026').date, '2026-12-20');
  assert.ok(!w.some(x => /Іван: ЄСВ/.test(x.key)), 'ЄСВ: ні');
  const ep = by('[ФОП] Олена: ЄП за III кв. 2026');
  assert.ok(!ep, 'строк III кв. (19.11) уже минув');
  assert.strictEqual(by('[ФОП] Олена: ЄСВ за IV кв. 2026'), undefined, 'ЄСВ за IV кв.: 20.01, за горизонтом');
  const w2 = c.fopWanted_(fops, rates, rows, '2026-10-15', '2026-11-30', {});
  const q3 = w2.find(x => x.key === '[ФОП] Олена: ЄП за III кв. 2026');
  assert.strictEqual(q3.date, '2026-11-19'); assert.strictEqual(q3.amount, 7500); assert.strictEqual(q3.who, 'Олена');
  assert.strictEqual(w2.find(x => x.key === '[ФОП] Олена: ВЗ за III кв. 2026').amount, 1500);
  assert.strictEqual(w2.find(x => x.key === '[ФОП] Олена: ЄСВ за III кв. 2026').amount, 5707.02);
  const paid = rows.concat([{ key: '2026-11-10', c: 'Єдиний податок', e: '✅ факт', m: 0, o: 7500, b: 7500, g: 'Олена' }]);
  assert.ok(!c.fopWanted_(fops, rates, paid, '2026-10-15', '2026-11-30', {}).some(x => x.key === '[ФОП] Олена: ЄП за III кв. 2026'), 'сплачено → без плану');
  assert.ok(!c.fopWanted_(fops, rates, rows, '2026-10-15', '2026-11-30', { 'Олена|III кв. 2026': true }).some(x => /Олена: (ЄП|ВЗ|ЄСВ) за III/.test(x.key)), '✅ → без плану');
});

t('plans sync: adds rows «🔁 план регулярний» with «[ФОП]», updates amounts in place, removes a future plan that is no longer needed, never touches your rows', () => {
  const env = setup(), c = env.ctx, f = env.ss.getSheetByName('ФОП'), j = env.ss.getSheetByName('Журнал');
  f.getRange('A14:E14').setValues([['Іван', '2', '', 'так', 'так']]);
  j.getRange('A5:H5').setValues([[new Date(), 777, 'Єдиний податок', 'мій ручний план', 'план', '', '', '']]);
  const st = c.fopPlansSync_(env.ss);
  assert.ok(st.added >= 2, JSON.stringify(st));
  const plans = () => c.readJournal_(env.ss).filter(o => o.d.indexOf('[ФОП]') === 0);
  assert.ok(plans().every(o => o.e === '🔁 план регулярний' && o.g === ''), 'один ФОП: «Хто» порожнє');
  const today = env.Utilities.formatDate(new Date(), 'Europe/Kiev', 'yyyy-MM-dd'), nm = c.addDays_(c.lastDayOf_(today.slice(0, 7)), 1).slice(0, 7);
  const label = vm.runInContext('MONTHS_UA', c)[Number(nm.slice(5)) - 1] + ' ' + nm.slice(0, 4), rt = c.fopRates_(env.ss, Number(nm.slice(0, 4)));
  assert.ok(plans().some(o => o.d === '[ФОП] Іван: ЄП за ' + label && o.b === rt.ep2 && o.key === nm + '-20'), plans().map(o => o.d + ' ' + o.b + ' ' + o.key).join('; '));
  assert.ok(plans().some(o => o.d === '[ФОП] Іван: ВЗ за ' + label && o.b === rt.vz12));
  f.getRange('C14').setValue(1000);
  const st2 = c.fopPlansSync_(env.ss);
  assert.ok(st2.updated >= 1 && st2.added === 0, JSON.stringify(st2));
  assert.ok(plans().filter(o => /: ЄП за/.test(o.d)).every(o => o.b === 1000));
  f.getRange('D14').setValue('ні');
  const st3 = c.fopPlansSync_(env.ss);
  assert.ok(st3.removed >= 1 && !plans().some(o => /: ВЗ за/.test(o.d)), 'ВЗ вимкнули → майбутні плани ВЗ прибрано');
  const mine = c.readJournal_(env.ss).find(o => o.d === 'мій ручний план');
  assert.ok(mine && mine.b === 777);
});

t('Telegram: limit alert once per threshold (80 → 90 → 100 %), tax reminder 5 days before', () => {
  const env = setup(), c = env.ctx, f = env.ss.getSheetByName('ФОП'), j = env.ss.getSheetByName('Журнал');
  const today = env.Utilities.formatDate(new Date(), 'Europe/Kiev', 'yyyy-MM-dd'), y = today.slice(0, 4);
  f.getRange('A14:E14').setValues([['Олена', '1', '', 'так', 'так']]);
  const put = (r, key, b, cat, note, status, svc) => { j.getRange(r, 1, 1, 8).setValues([[env.Utilities.parseDate(key, 'Europe/Kiev', 'yyyy-MM-dd'), b, cat, note, status, '', '', '']]);
    Object.keys(svc).forEach(col => j.put(r, env.colNum(col), svc[col], j.cell(r, env.colNum(col)).f)); };
  const lim = c.fopRates_(env.ss, Number(y)).limit[1], part = Math.round(lim * 0.831);   // 83 % ліміту 1 групи нинішнього року
  put(5, y + '-01-01', part, 'Дохід ФОП', '', '✅ факт', { M: 0, O: part });
  put(6, c.addDays_(today, 5), 3099.84, 'ЄСВ', '[ФОП] Олена: ЄСВ за IV кв. ' + y, '🔁 план регулярний', { M: 1 });
  const m1 = c.buildMorning_(env.ss, {});
  assert.ok(m1.alerts.some(a => /ФОП Олена/.test(a) && /83 %/.test(a)), m1.alerts.join('\n'));
  assert.ok(m1.alerts.some(a => /Олена: ЄСВ за IV кв/.test(a) && /через 5 днів/.test(a)));
  assert.ok(!c.buildMorning_(env.ss, {}).alerts.some(a => /ФОП Олена/.test(a)), 'вдруге той самий поріг: без тривоги');
  j.getRange('B5').setValue(lim + 5000); j.put(5, 15, lim + 5000, j.cell(5, 15).f);
  assert.ok(c.buildMorning_(env.ss, {}).alerts.some(a => /⛔/.test(a) && /100 %/.test(a)));
});

t('B-68 (0.5.29): рахунок ФОП підключено, а групи немає: нагадування вранці одразу й далі раз на тиждень, рядок у «Стані таблиці»; група є чи модуль вимкнено: тиша', () => {
  const env = setup(), c = env.ctx, D = k => env.Utilities.parseDate(k, 'Europe/Kiev', 'yyyy-MM-dd'), today = c.todayKey_(env.ss);
  const ask = () => c.buildMorning_(env.ss, {}).alerts.filter(a => /ФОП без групи/.test(a));
  assert.strictEqual(ask().length, 0, 'рахунку ФОП немає: тиша');
  c.accEnsure_(env.ss, { key: 'mono:fop1', name: 'Mono ФОП *0002', bank: 'Mono', kind: 'рахунок ФОП' });
  const a = ask();
  assert.strictEqual(a.length, 1);
  assert.ok(/Рахунок ФОП підключено, а групу не вказано: податки \(ЄП, військовий збір, ЄСВ\) і їхні строки не плануються\. Вкажіть групу: «🚀 Підключення», крок 1, або аркуш «ФОП», колонка «Група»\.$/.test(a[0]), a[0]);
  assert.strictEqual(ask().length, 0, 'того ж дня вдруге: ні');
  env.docProps.setProperty('fop_ask', c.addDays_(today, -6)); assert.strictEqual(ask().length, 0, 'за 6 днів: ще ні');
  env.docProps.setProperty('fop_ask', c.addDays_(today, -7)); assert.strictEqual(ask().length, 1, 'за тиждень: знову');
  // платіж єдиного податку, більший за місячний максимум 2 групи: підказка про 3 групу; рядок у «Стані»
  env.ss.getSheetByName('Журнал').getRange('A5:E5').setValues([[D(c.addDays_(today, -30)), 6400, 'Єдиний податок', 'ЄП за квартал', '✅ факт']]);
  assert.ok(/схоже на 3 групу\.$/.test(c.fopNeedGroup_(env.ss, c.readJournal_(env.ss)).text));
  assert.ok(/^⚠️ Рахунок ФОП підключено, а групу не вказано/.test(c.fopAskLine_(env.ss)));
  // групу вказано (панель «Підключення»): нагадувань немає
  env.ss.getSheetByName('ФОП').getRange('A14:E14').setValues([['Я', 3, '', 'так', 'так']]);
  env.docProps.deleteProperty('fop_ask');
  assert.strictEqual(ask().length, 0); assert.strictEqual(c.fopAskLine_(env.ss), '');
  // модуль «ФОП» вимкнено: теж тиша
  env.ss.getSheetByName('ФОП').getRange('A14:E14').clearContent(); c.modSet_(env.ss, 'fop', false);
  assert.strictEqual(ask().length, 0); assert.strictEqual(c.fopNeedGroup_(env.ss, []), null);
});

/* ---------- версія 0.6.0: новий рік ---------- */

const at = (k, hm) => Date.parse(k + 'T' + (hm || '12:00') + ':00+02:00');
/** Шаблон зібрано k-го числа; ФОП: Олена, 2 група. */
function setupAt(k, group) {
  const env = makeEnv();
  kit.freeze(env, at(k));
  env.ss.insertSheet('Аркуш1'); env.ctx.setupTemplate(); env.ctx.modSet_(env.ss, 'fop', true);
  env.ss.getSheetByName('ФОП').getRange('A14:E14').setValues([['Олена', group || '2', '', 'так', 'так']]);
  return env;
}
const go = (env, k) => { kit.freeze(env, at(k)); return env.ctx.fopPlansSync_(env.ss); };
const fopPlans = env => env.ctx.readJournal_(env.ss).filter(o => o.d.indexOf('[ФОП]') === 0).map(o => o.d.slice(6) + ' = ' + o.b + ' до ' + o.key);
const year = env => env.ss.getSheetByName('ФОП').getRange('B20').getValue();

t('0.6.0: ставки 2027 на аркуші; кожен податок за ставкою року, за який платять: ЄСВ за IV кв. 2026 у січні 2027 за 2026-м, ЄП і ВЗ за січень за 2027-м', () => {
  const env = setupAt('2026-12-28'), f = env.ss.getSheetByName('ФОП');
  assert.strictEqual(JSON.stringify(f.getRange('A7:L7').getValues()[0]), JSON.stringify([2027, 9546, 3691, 369.1, 1909.2, 5, 2100.12, 954.6, 1, 1594182, 7961364, 11140182]));
  go(env, '2026-12-28');
  assert.strictEqual(JSON.stringify(fopPlans(env).sort()), JSON.stringify(['Олена: ВЗ за січень 2027 = 954.6 до 2027-01-20', 'Олена: ЄП за січень 2027 = 1909.2 до 2027-01-20', 'Олена: ЄСВ за IV кв. 2026 = 5707.02 до 2027-01-20'].sort()));
  go(env, '2027-01-02');
  assert.ok(fopPlans(env).indexOf('Олена: ЄСВ за IV кв. 2026 = 5707.02 до 2027-01-20') >= 0, 'після Нового року сума та сама: ' + fopPlans(env).join('; '));
  assert.ok(fopPlans(env).indexOf('Олена: ЄП за лютий 2027 = 1909.2 до 2027-02-20') >= 0);
  // I кв. 2027 уже за 2027-м; 3 група: ЄСВ за IV кв. 2026 так само
  go(env, '2027-04-02');
  assert.ok(fopPlans(env).indexOf('Олена: ЄСВ за I кв. 2027 = 6300.36 до 2027-04-20') >= 0, fopPlans(env).join('; '));
});

t('0.6.0: рік у B20 сам переходить на новий після строків IV кварталу, один раз; облік почато в новому році: одразу; давня копія шаблону: на нинішній', () => {
  const env = setupAt('2026-12-28');
  go(env, '2027-01-02'); assert.strictEqual(year(env), 2026, 'до 20 лютого на аркуші ще 2026: там IV квартал');
  go(env, '2027-02-20'); assert.strictEqual(year(env), 2026);
  go(env, '2027-02-21'); assert.strictEqual(year(env), 2027);
  env.ss.getSheetByName('ФОП').getRange('B20').setValue(2026);         // подивитись минулий рік
  go(env, '2027-02-22'); assert.strictEqual(year(env), 2026, 'ваш рік скрипт не міняє');
  go(env, '2028-02-21'); assert.strictEqual(year(env), 2028, 'наступного року переходить знову');
  const b = setupAt('2026-12-28');
  b.ss.getSheetByName('Налаштування').getRange('B4').setValue(new Date(at('2027-01-01', '00:00')));
  go(b, '2027-01-02'); assert.strictEqual(year(b), 2027, 'почали облік у січні: минулий рік не потрібен');
  const old = setupAt('2026-12-28'); old.docProps.deleteProperty('fop_seen');   // копія шаблону: властивості не копіюються
  go(old, '2028-01-10'); assert.strictEqual(year(old), 2027);
});

t('0.6.0: «✅» і «Сплачено вручну» окремо для кожного року: перехід року їх не губить і не переносить на новий; закритий IV кв. минулого року не вертається в плани', () => {
  const env = setupAt('2026-12-28', '3'), c = env.ctx, f = env.ss.getSheetByName('ФОП'), j = env.ss.getSheetByName('Журнал');
  j.getRange('A5:E5').setValues([[env.Utilities.parseDate('2026-12-10', 'Europe/Kiev', 'yyyy-MM-dd'), 80000, 'Дохід ФОП', 'оплата', '✅ факт']]);
  j.put(5, 13, 0, j.cell(5, 13).f); j.put(5, 15, 80000, j.cell(5, 15).f);
  go(env, '2027-01-02');
  ['Олена: ЄСВ за IV кв. 2026 = 5707.02 до 2027-01-20', 'Олена: ЄП за IV кв. 2026 = 4000 до 2027-02-19', 'Олена: ВЗ за IV кв. 2026 = 800 до 2027-02-19'].forEach(x => assert.ok(fopPlans(env).indexOf(x) >= 0, x + ' у ' + fopPlans(env).join('; ')));
  f.getRange('A23:A26').setValues([['Олена'], ['Олена'], ['Олена'], ['Олена']]); ['I', 'II', 'III', 'IV'].forEach((q, i) => f.getRange(23 + i, 2).setValue(q + ' кв.'));   // формули аркуша
  f.getRange('J25:K26').setValues([[1500, ''], ['', '✅']]);
  go(env, '2027-01-03');
  assert.ok(!fopPlans(env).some(x => /IV кв\. 2026/.test(x)), 'IV кв. закрито: ' + fopPlans(env).join('; '));
  // ви змінили рік: onEdit одразу міняє позначки
  f.getRange('B20').setValue(2027); c.onEdit({ range: f.getRange('B20'), value: 2027 });
  assert.strictEqual(JSON.stringify(f.getRange('J23:K26').getValues()), JSON.stringify(Array(4).fill(['', ''])), 'у 2027 позначок ще немає');
  f.getRange('K23').setValue('✅');
  go(env, '2027-01-04');
  assert.ok(!fopPlans(env).some(x => /IV кв\. 2026/.test(x)), 'на аркуші 2027, а закритий IV кв. 2026 пам\'ятаємо');
  f.getRange('B20').setValue(2026); c.onEdit({ range: f.getRange('B20'), value: 2026 });
  assert.strictEqual(JSON.stringify(f.getRange('J25:K26').getValues()), JSON.stringify([[1500, ''], ['', '✅']])); assert.strictEqual(f.getRange('K23').getValue(), '');
  go(env, '2027-02-21');
  assert.strictEqual(year(env), 2027); assert.strictEqual(JSON.stringify(f.getRange('J23:K26').getValues()), JSON.stringify([['', '✅'], ['', ''], ['', ''], ['', '']]), 'позначки 2027 на місці');
});

t('0.6.0: таблиця до версії 57 (рядок лише 2026, ваша правка в ньому): крок додає 2027 і підказку, ваше не чіпає; повторно нічого; без вільного рядка мовчить', () => {
  const env = setupAt('2026-12-28'), c = env.ctx, f = env.ss.getSheetByName('ФОП'), dp = env.docProps;
  f.getRange('A7:M7').setValues([Array(13).fill('')]); f.getRange('C20').setValue(''); f.getRange('E6').setValue(1700); dp.deleteProperty('fop_seen'); dp.setProperty('schema_v', '56');
  assert.strictEqual(c.fopOk57_(env.ss), false);
  const r = c.schemaRun_(env.ss);
  assert.ok(r.ran && r.rep.steps.some(x => x.v === 57 && /ставки на 2027 рік/.test(x.lines[0])), JSON.stringify(r.rep.steps));
  assert.strictEqual(f.getRange('E6').getValue(), 1700, 'ваша ставка'); assert.strictEqual(f.getRange('E7').getValue(), 1909.2); assert.strictEqual(year(env), 2026);
  assert.ok(/ставок на "&\$B\$20&" рік/.test(f.getRange('C20').getFormula()));
  f.getRange('E7').setValue(1800);
  assert.strictEqual(c.fopRatesAdd_(env.ss).length, 0); assert.strictEqual(f.getRange('E7').getValue(), 1800, 'рядок 2027 уже ваш');
  f.getRange('A6:A10').setValues([[2022], [2023], [2024], [2025], [2026]]);
  assert.strictEqual(c.fopRatesAdd_(env.ss).length, 0); assert.strictEqual(c.fopOk57_(env.ss), true, 'місця немає: ваші рядки лишаються');
});

t('0.6.0: ставок цього року немає: рядок у «Стані таблиці»; перенесення зі старої копії повертає рядок 2027 і не плутає позначки років', () => {
  const env = setupAt('2026-12-28'), c = env.ctx, f = env.ss.getSheetByName('ФОП');
  assert.strictEqual(c.fopAskLine_(env.ss), '');
  kit.freeze(env, at('2028-01-03'));
  assert.ok(/^⚠️ Ставок ФОП на 2028 рік/.test(c.fopAskLine_(env.ss)), c.fopAskLine_(env.ss));
  const old = setupAt('2026-12-28'), fo = old.ss.getSheetByName('ФОП'), dst = setupAt('2027-03-01');
  fo.getRange('A7:M7').setValues([Array(13).fill('')]); fo.getRange('E6').setValue(1650); fo.getRange('K26').setValue('✅');
  dst.addSpreadsheet('OLD', old.ss);
  assert.strictEqual(year(dst), 2027);
  const r = dst.ctx.migrateCore_(old.ss, dst.ss), fd = dst.ss.getSheetByName('ФОП');
  assert.ok(r.lines.some(l => /ставки 2027 року на місці/.test(l)), r.lines.join('\n'));
  assert.strictEqual(fd.getRange('E6').getValue(), 1650); assert.strictEqual(fd.getRange('E7').getValue(), 1909.2);
  assert.strictEqual(year(dst), 2026, 'рік старої копії'); assert.strictEqual(fd.getRange('K26').getValue(), '✅');
  go(dst, '2027-03-01');
  assert.strictEqual(year(dst), 2027, 'строки IV кв. минули'); assert.strictEqual(fd.getRange('K26').getValue(), '', '«✅» 2026 року не стала позначкою 2027-го');
  assert.ok(/"2026":\{"Олена\|IV кв\."/.test(dst.docProps.getProperty('fop_marks')), String(dst.docProps.getProperty('fop_marks')));
});

console.log(n + ' tests passed');
