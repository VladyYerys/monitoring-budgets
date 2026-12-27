// Шапка журналу G1:H1 за весь місяць «моїх» (версія 0.5.16, крок 41; з 0.5.21 календарний) і «Комісія за грейс» на «Регулярних». Дані вигадані.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const K = (c, s) => vm.runInContext(s, c);

function setup() {
  const env = makeEnv({});
  env.ss.insertSheet('Аркуш1');
  env.ctx.setupTemplate();
  return env;
}
const day = (env, d) => env.Utilities.formatDate(new Date(Date.now() + (d || 0) * 86400000), 'Europe/Kiev', 'yyyy-MM-dd');

t('«Головне»: місяць «моїх» (ключ: з 0.5.21 календарний місяць; на кінець: усі надходження в «мої» мінус витрати плюс плани місяця за датою; на день до кінця місяця); шапка G1:H1', () => {
  const env = setup(), c = env.ctx, m = env.ss.getSheetByName('Головне'), j = env.ss.getSheetByName('Журнал');
  const rows = m.getRange('A1:B120').getValues(), fx = m.getRange('B1:B120').getFormulas();
  const at = l => { const i = rows.findIndex(r => r[0] === l); assert.ok(i >= 0, 'немає «' + l + '»'); return { f: fx[i][0], row: i + 1 }; };
  const key = at('Місяць «моїх»: ключ'), tot = at('Місяць «моїх»: на кінець за планом'), perDay = at('Місяць «моїх»: вільно на день');
  assert.strictEqual(key.f, '=EOMONTH(TODAY(),-1)+1');
  const w = "'Журнал'!$A$5:$A$3004,\">=\"&B" + key.row + ",'Журнал'!$A$5:$A$3004,\"<=\"&EOMONTH(B" + key.row + ',0)';
  // версія 0.5.28 (B-38): плани без нижньої межі дати: з минулою датою з попередніх місяців вони теж «сьогодні»
  assert.strictEqual(tot.f, "=SUMIFS('Журнал'!$S$5:$S$3004," + w + ")-SUMIFS('Журнал'!$T$5:$T$3004," + w + ")+SUMIFS('Журнал'!$AI$5:$AI$3004,'Журнал'!$A$5:$A$3004,\"<=\"&EOMONTH(B" + key.row + ',0))');
  assert.strictEqual(perDay.f, '=IF(N(B' + tot.row + ')<=0,0,B' + tot.row + '/MAX(1,EOMONTH(B' + key.row + ',0)-TODAY()+1))');
  assert.ok(rows.findIndex(r => r[0] === 'Період «моїх»: ключ') < key.row - 1, 'рядки місяця в кінці: інші на своїх місцях');
  const g1 = j.getRange('G1').getFormula(), h1 = j.getRange('H1').getFormula();
  assert.ok(/^=IFERROR\(CHOOSE\(MONTH\(/.test(g1) && /"Січень","Лютий",.*"Грудень"\)&IF\(/.test(g1) && /"Місяць: вільно"\)$/.test(g1), g1);
  assert.ok(/MATCH\("Місяць «моїх»: на кінець за планом"/.test(h1));
  assert.ok(/MATCH\("Вхід у ліміт: дата"/.test(j.getRange('K1').getFormula()), 'період до зарплати лишається в K1');
});

t('«Комісія за грейс»: рядок на «Регулярних» (сума й «З» з «Головного»), плани щомісяця в останній день від строку; боргу немає: без планів; крок 41', () => {
  const env = setup(), c = env.ctx, reg = env.ss.getSheetByName('Регулярні'), m = env.ss.getSheetByName('Головне'), tz = 'Europe/Kiev';
  const D = x => env.Utilities.parseDate(x, tz, 'yyyy-MM-dd');
  const idx = () => reg.getRange('A5:A60').getValues().findIndex(r => r[0] === 'Комісія за грейс');
  assert.ok(idx() < 0, 'нова порожня таблиця: рядка немає');
  assert.strictEqual(c.graceRuleAdd_(env.ss), true); assert.ok(idx() >= 0);
  const lab = l => 1 + m.getRange('A1:A120').getValues().findIndex(r => r[0] === l);
  const due = c.lastDayOf_(c.addDays_(c.lastDayOf_(day(env, 0).slice(0, 7)), 1).slice(0, 7));    // кінець наступного місяця
  m.getRange(lab('Грейс: комісія, якщо все переказами'), 2).setValue(1840); m.getRange(lab('Грейс: строк'), 2).setValue(D(due));
  c.regPlansSync_(env.ss);
  const r = 5 + idx(), v = reg.getRange(r, 1, 1, 11).getValues()[0];
  assert.strictEqual(JSON.stringify([v[0], v[1], v[2], v[3], v[4], c.dateKey_(v[5], tz), v[8], v[10]]),
    JSON.stringify(['Комісія за грейс', 'Комісії й відсотки банку', 1840, 31, 'щомісяця', due, 'так', 'платіж']));
  assert.ok(/Суму й «З» ставить скрипт/.test(reg.getRange(r, 1).getNotes()[0][0]));
  const plans = () => c.readJournal_(env.ss).filter(o => o.d.indexOf('[Регулярний] Комісія за грейс:') === 0 && o.e === '🔁 план регулярний');
  assert.strictEqual(JSON.stringify(plans().map(o => [o.key, o.b, o.c])), JSON.stringify([[due, 1840, 'Комісії й відсотки банку']]), 'лише від строку');
  // боргу на грейсі немає: 0, планів немає, у «Стані» пояснення
  m.getRange(lab('Грейс: комісія, якщо все переказами'), 2).setValue(0);
  c.regPlansSync_(env.ss);
  const r2 = 5 + idx();
  assert.strictEqual(reg.getRange(r2, 3).getValue(), 0); assert.strictEqual(plans().length, 0);
  assert.ok(/боргу на грейсі немає/.test(reg.getRange(r2, 10).getValue()), reg.getRange(r2, 10).getValue());
  // видалили рядок: крок сам не повертає (лише раз)
  reg.getRange(r2, 1, 1, 16).setValues([Array(16).fill('')]);
  assert.strictEqual(c.graceRuleAdd_(env.ss), true, 'функція додає, якщо немає');
  reg.getRange(5 + idx(), 1, 1, 16).setValues([Array(16).fill('')]);
  m.getRange(1, 1, 120, 1).getValues().forEach((x, i) => { if (/^Місяць «моїх»/.test(x[0])) m.getRange(i + 1, 1).setValue(''); });
  const j = env.ss.getSheetByName('Журнал');
  j.getRange('A5:E5').setValues([[D(day(env, -1)), 100, 'Продукти', 'хліб', '✅ факт']]);      // таблиця з записами: оновлення додає рядок
  env.docProps.deleteProperty('grace_rule');
  env.docProps.setProperty('schema_v', '40');
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 41).done(env.ss), false);
  assert.strictEqual(c.schemaTick_(env.ss), true);
  assert.ok(c.mainHasLabel_(env.ss, 'Місяць «моїх»: на кінець за планом') && idx() >= 0);
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 41).done(env.ss), true);
  reg.getRange(5 + idx(), 1, 1, 16).setValues([Array(16).fill('')]);
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 41).done(env.ss), true, 'видалили рядок: крок зроблено, не повертає');
});

t('«Комісія за грейс» з\'являється сама (версія 0.5.18): крок 41 її не додав; немає вільного рядка: замість прикладу; ви видалили: не повертається', () => {
  const env = setup(), c = env.ctx, reg = env.ss.getSheetByName('Регулярні'), m = env.ss.getSheetByName('Головне'), j = env.ss.getSheetByName('Журнал'), tz = 'Europe/Kiev';
  const D = x => env.Utilities.parseDate(x, tz, 'yyyy-MM-dd'), names = () => reg.getRange('A5:A54').getValues().map(r => r[0]);
  const idx = () => names().indexOf('Комісія за грейс'), lab = l => 1 + m.getRange('A1:A120').getValues().findIndex(r => r[0] === l);
  const due = c.lastDayOf_(c.addDays_(c.lastDayOf_(day(env, 0).slice(0, 7)), 1).slice(0, 7));
  m.getRange(lab('Грейс: комісія, якщо все переказами'), 2).setValue(1915); m.getRange(lab('Грейс: строк'), 2).setValue(D(due));
  env.docProps.setProperty('grace_rule', '1');                                   // крок 41 пройшов, а рядка немає
  c.regPlansSync_(env.ss);
  assert.ok(idx() < 0, 'порожня таблиця (лише приклади): не додаємо');
  j.getRange('A5:E5').setValues([[D(day(env, -1)), 100, 'Продукти', 'хліб', '✅ факт']]);
  const r = c.regPlansSync_(env.ss);
  assert.ok(idx() >= 0 && r.grace === 'added', r.grace);
  const row = reg.getRange(5 + idx(), 1, 1, 11).getValues()[0];
  assert.strictEqual(JSON.stringify([row[1], row[2], row[3], c.dateKey_(row[5], tz), row[8], row[10]]), JSON.stringify(['Комісії й відсотки банку', 1915, 31, due, 'так', 'платіж']));
  const plans = () => c.readJournal_(env.ss).filter(o => o.d.indexOf('[Регулярний] Комісія за грейс:') === 0 && o.e === '🔁 план регулярний');
  assert.strictEqual(JSON.stringify(plans().map(o => [o.key, o.b])), JSON.stringify([[due, 1915]]), 'план одразу');
  assert.ok(/додано рядок «Комісія за грейс»/.test(c.graceRowText_(r.grace)));
  // ви видалили рядок: більше не з'являється
  reg.getRange(5 + idx(), 1, 1, 21).clearContent();
  c.regPlansSync_(env.ss); c.regPlansSync_(env.ss);
  assert.ok(idx() < 0 && env.docProps.getProperty('grace_row') === 'gone');
  assert.strictEqual(plans().length, 0);
  // інша таблиця: «Регулярні» повні (свої рядки й приклади): рядок замість останнього прикладу
  env.docProps.deleteProperty('grace_row');
  names().forEach((x, i) => { if (!x) reg.getRange(5 + i, 1, 1, 9).setValues([['Моє правило ' + i, 'Продукти', 100, 5, 'щомісяця', '', '', '', 'ні']]); });
  const ex = K(c, 'REG_EXAMPLES').map(x => x[0]), lastEx = names().filter(x => ex.indexOf(x) >= 0).pop();
  const r2 = c.regPlansSync_(env.ss);
  assert.ok(idx() >= 0 && names().indexOf(lastEx) < 0 && r2.grace === 'added:' + lastEx, r2.grace);
  assert.ok(/замість прикладу/.test(c.graceRowText_(r2.grace)));
  // ні вільного рядка, ні прикладу: «full», у звіті підказка
  env.docProps.deleteProperty('grace_row');
  reg.getRange(5 + idx(), 1, 1, 21).clearContent();
  names().forEach((x, i) => { if (!x || ex.indexOf(x) >= 0) { reg.getRange(5 + i, 1, 1, 9).setValues([['Ще правило ' + i, 'Продукти', 100, 5, 'щомісяця', '', '', '', 'ні']]); reg.getRange(5 + i, 1).setNote(''); } });
  const r3 = c.regPlansSync_(env.ss);
  assert.ok(idx() < 0 && r3.grace === 'full' && /Усі 50 рядків зайняті/.test(c.graceRowText_('full')));
  reg.getRange(5 + 3, 1, 1, 21).clearContent();
  assert.strictEqual(c.regPlansSync_(env.ss).grace, 'added', 'звільнили рядок: додається');
});

t('плани правила, раніше за його «З», прибираються (і прострочені)', () => {
  const c = setup().ctx;
  const rule = { i: 0, name: 'Комісія за грейс', cat: 'Комісії й відсотки банку', amt: 1840, day: 31, per: 'щомісяця', from: '2026-12-31', to: '', who: '', on: true, debt: false, budget: false, bank: '' };
  const old = { row: 50, key: '2026-11-30', b: 1840, c: 'Комісії й відсотки банку', d: '[Регулярний] Комісія за грейс: 11.2026', e: '🔁 план регулярний', bank: ['', '', '', '', '', ''], blank: false };
  const w = c.regWanted_([rule], [old], '2026-12-02', '2027-01-31', {});
  assert.ok(w.paid.indexOf(old.d) >= 0 && !w.state[0].over, JSON.stringify(w.state[0]));
  assert.ok(w.want.some(x => x.key === '[Регулярний] Комісія за грейс: 12.2026' && x.date === '2026-12-31'));
});

console.log(n + ' tests passed');
