// Фаза 2 оптимізації (0.5.22): не робити зайвого. Запуск, у якому нічого не змінилось, журнал не перечитує; копія для захисту
// пишеться лише там, де змінилась; «📏 План і факт» переписується, лише коли змінився зміст; шапка «Регулярних» читається раз
// за синхронізацію. Захист журналу при цьому працює як і раніше. Дані вигадані.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock');
const kit = require('./perfkit');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const K = (c, s) => vm.runInContext(s, c);
const TZ = 'Europe/Kiev', MIN = 60000, SHADOW = '🛡 Захист журналу', PF = '📏 План і факт';

function setup() {
  const env = makeEnv({});
  env.ss.insertSheet('Аркуш1');
  env.ctx.setupTemplate();
  env.C = kit.instrument(env);
  return env;
}
const day = (env, d) => env.Utilities.formatDate(new Date(Date.now() + (d || 0) * 86400000), TZ, 'yyyy-MM-dd');
const D = (env, k) => env.Utilities.parseDate(k, TZ, 'yyyy-MM-dd');
const facts = (env, list) => { const j = env.ss.getSheetByName('Журнал'), at = env.ctx.readJournal_(env.ss).find(o => o.blank).row;
  j.getRange(at, 1, list.length, 5).setValues(list.map(x => [D(env, day(env, x[0])), x[1], x[2], x[3], '✅ факт'])); return at; };
const shadowRows = env => env.ss.getSheetByName(SHADOW).getRange(5, 1, 3000, 1).getValues().map(r => String(r[0] || ''));
const journalEnc = env => { const c = env.ctx, j = env.ss.getSheetByName('Журнал'), a = j.getRange(5, 1, 3000, 8).getValues(), b = j.getRange(5, 25, 3000, 8).getValues();
  return a.map((v, i) => c.shadowEnc_(v.concat(b[i]))); };
// «давно»: позначки старші за 6 хв (після активності журнал звіряється ще двічі), остання звірка сьогодні
// журнал звірено з копією: зайняту частину прочитано (A…H і Y…AF, щонайменше 100 рядків), а що нижче порожньо, підтвердила сама таблиця (версія 0.5.24)
const checked = m => m.sheet('Журнал').readCells >= 100 * 16 && m.probes >= 2;
const calm = env => env.docProps.setProperties({ lastEdit: String(Date.now() - 20 * MIN), jdirty: String(Date.now() - 20 * MIN), shadow_t: String(Date.now() - 5 * MIN),
  shadow_day: day(env, 0), sort_seen: String(Date.now()), sort_day: day(env, 0) });

t('запуск без змін: журнал і копію не читає зовсім; правка, пункт меню, імпорт, новий день: звіряє; після звірки знову не читає', () => {
  const env = setup(), c = env.ctx, dp = env.docProps, C = env.C;
  facts(env, [[-3, 120, 'Продукти', 'TECHNOMIX'], [-1, 80, 'Продукти', 'HOMEMAX']]);
  dp.setProperty('lastEdit', String(Date.now() - 2 * MIN));
  c.mbsTick();                                                            // перший запуск: порядок, плани, щоденні етапи, копія
  assert.deepStrictEqual(shadowRows(env), journalEnc(env), 'копія дорівнює журналу');
  const tick = () => kit.measure(C, () => c.mbsTick());
  calm(env);
  let m = tick();
  assert.strictEqual(m.sheet('Журнал').readCells, 0, 'журнал не читається: ' + JSON.stringify(m.sheet('Журнал')));
  assert.strictEqual(m.sheet(SHADOW).readCells, 0); assert.strictEqual(m.writes, 0); assert.ok(m.readCells < 200, 'усього клітинок ' + m.readCells);
  // правка в журналі (onEdit ставить lastEdit) → порядок і звірка; через 15 хв ще раз (пільгові 6 хв), далі тиша
  dp.setProperty('lastEdit', String(Date.now() - 2 * MIN));
  assert.ok(checked(tick()), 'після правки звірено');
  assert.ok(checked(tick()), 'ще раз: остання звірка надто близько до правки');
  calm(env);
  assert.strictEqual(tick().sheet('Журнал').readCells, 0);
  // пункт меню, розклад (не «тихий») чи імпорт: позначка jdirty → звірка
  const mark = () => Number(dp.getProperty('jdirty'));
  let was = mark();
  assert.strictEqual(c.menuOk_('тест'), true); assert.ok(mark() > was, 'пункт меню ставить позначку');
  assert.ok(checked(tick()), 'після пункту меню звірено');
  calm(env); was = mark();
  assert.strictEqual(c.quietOk_(true), true); assert.strictEqual(mark(), was, '«тихий» запуск (кожні 15 хв, onEdit) позначки не ставить');
  assert.strictEqual(c.quietOk_(), true); assert.ok(mark() > was, 'інший розклад ставить');
  calm(env); was = mark();
  c.schemaRun_(env.ss); assert.ok(mark() > was, 'кроки таблиці ставлять');
  // новий день: звірка раз на добу навіть без позначок
  calm(env); dp.setProperty('shadow_day', day(env, -1));
  assert.ok(checked(tick()), 'новий день: звірено');
  assert.strictEqual(dp.getProperty('shadow_day'), day(env, 0));
  calm(env);
  assert.strictEqual(tick().sheet('Журнал').readCells, 0);
});

t('скрипт написав у журнал у цьому ж запуску (плани з «Регулярних»): копію звірено й оновлено одразу, без позначок', () => {
  const env = setup(), c = env.ctx, dp = env.docProps, reg = env.ss.getSheetByName('Регулярні');
  dp.setProperty('lastEdit', String(Date.now() - 2 * MIN));
  c.mbsTick();
  const free = 5 + reg.getRange('A5:A54').getValues().findIndex(x => !x[0]);
  reg.getRange('A' + free + ':I' + free).setValues([['Хмарне сховище', 'Підписки', 340, 22, 'щомісяця', '', '', '', 'так']]);
  calm(env);
  dp.setProperty('reg_edit', String(Date.now()));                         // правка «Регулярних»: плани оновить запуск (а lastEdit журналу не чіпали)
  c.mbsTick();
  const plans = c.readJournal_(env.ss).filter(o => o.d.indexOf('[Регулярний] Хмарне сховище') === 0);
  assert.ok(plans.length >= 1, 'плани поставлено');
  assert.deepStrictEqual(shadowRows(env), journalEnc(env), 'копія дорівнює журналу');
  assert.ok(shadowRows(env).some(x => x.indexOf('Хмарне сховище') >= 0), 'план уже в копії');
});

t('копія для захисту: без змін жодного запису; змінився рядок: пишеться лише смуга від першого до останнього зміненого; A1 лише разом зі змінами', () => {
  const env = setup(), c = env.ctx, C = env.C, j = env.ss.getSheetByName('Журнал');
  const at = facts(env, [[-5, 100, 'Продукти', 'TECHNOMIX'], [-4, 110, 'Продукти', 'HOMEMAX'], [-3, 120, 'Продукти', 'PETHOUSE'], [-2, 130, 'Продукти', 'MEBLIMAX'], [-1, 140, 'Продукти', 'CLOUDTEST']]);
  c.shadowSave_(env.ss);
  const a1 = () => String(env.ss.getSheetByName(SHADOW).getRange(1, 1).getValue());
  let m = kit.measure(C, () => c.shadowSave_(env.ss));
  assert.strictEqual(m.sheet(SHADOW).writes, 0, 'без змін: ' + JSON.stringify(m.sheet(SHADOW)));
  const meta = a1();
  j.getRange(at + 1, 2).setValue(111);
  m = kit.measure(C, () => c.shadowSave_(env.ss));
  assert.strictEqual(m.sheet(SHADOW).writeCells, 2, 'один рядок і A1: ' + JSON.stringify(m.sheet(SHADOW)));
  assert.deepStrictEqual(shadowRows(env), journalEnc(env));
  assert.ok(a1() !== meta && JSON.parse(a1()).max === j.getMaxRows());
  j.getRange(at, 4).setValue('TECHNOMIX · уточнено'); j.getRange(at + 4, 2).setValue(141);
  m = kit.measure(C, () => c.shadowSave_(env.ss));
  assert.strictEqual(m.sheet(SHADOW).writeCells, 5 + 1, 'смуга з 5 рядків і A1');
  assert.deepStrictEqual(shadowRows(env), journalEnc(env));
  // сортування без змін порядку: копія не пишеться; стерте з журналу, як і раніше, повертається з копії
  env.docProps.setProperty('lastEdit', '0');
  c.sortCore_(env.ss);
  m = kit.measure(C, () => c.sortCore_(env.ss));
  assert.strictEqual(m.sheet(SHADOW).writes, 0, 'порядок той самий: копія не пишеться');
  const row = c.readJournal_(env.ss).find(o => o.d === 'PETHOUSE').row;
  j.getRange(row, 2).setValue('');
  c.onEdit({ range: j.getRange(row, 2), value: undefined, oldValue: 120 });
  assert.strictEqual(j.getRange(row, 2).getValue(), 120, 'стерту суму повернуто з копії');
});

t('«📏 План і факт»: без змін жодного запису; змінився зміст: переписано, зайві рядки прибрано; новий день: лише рядок «Оновлено»', () => {
  const env = setup(), c = env.ctx, C = env.C, ss = env.ss, reg = ss.getSheetByName('Регулярні'), pf = ss.getSheetByName(PF);
  const free = 5 + reg.getRange('A5:A54').getValues().findIndex(x => !x[0]);
  reg.getRange('A' + free + ':I' + (free + 1)).setValues([['Оренда тест', 'Оренда житла', 9400, 3, 'щомісяця', '', '', '', 'так'], ['Хмарне сховище', 'Підписки', 340, 5, 'щомісяця', '', '', '', 'так']]);
  const d2 = c.prevYm_(c.prevYm_(day(env, 0).slice(0, 7)));                // рівно два місяці тому (і 1 січня теж)
  const key = () => d2.slice(5) + '.' + d2.slice(0, 4), j = ss.getSheetByName('Журнал');
  const done = [['[Регулярний] Оренда тест: ' + key(-2) + ' · ✓ факт 03.' + key(-2) + ' · 9 400 ₴', 9400, 'Оренда житла'], ['[Регулярний] Хмарне сховище: ' + key(-2) + ' · ✓ факт 06.' + key(-2) + ' · 360 ₴', 340, 'Підписки']];
  j.getRange(5, 1, 2, 5).setValues(done.map((x, i) => [D(env, d2 + (i ? '-05' : '-03')), x[1], x[2], x[0], '☑ план виконано']));
  const all = () => JSON.stringify(pf.getRange(1, 1, Math.max(pf.getLastRow(), 5), 10).getValues().slice(3));
  assert.strictEqual(c.pfSync_(ss), true, 'перший раз: записано');
  const first = all(), a3 = String(pf.getRange(3, 1).getValue());
  assert.ok(/Оренда тест/.test(first) && /Хмарне сховище/.test(first) && /^Оновлено \d\d\.\d\d\.\d{4} \d\d:\d\d · виконаних планів/.test(a3), a3);
  let m = kit.measure(C, () => c.pfSync_(ss));
  assert.strictEqual(m.out, false); assert.strictEqual(m.sheet(PF).writes, 0, 'без змін: ' + JSON.stringify(m.sheet(PF)));
  assert.ok(m.sheet(PF).readCells < 1000, 'читається лише заповнена частина: ' + m.sheet(PF).readCells);
  assert.strictEqual(all(), first);
  // новий день: лише рядок «Оновлено»
  pf.getRange(3, 1).setValue(a3.replace(/^Оновлено \d\d\.\d\d\.\d{4}/, 'Оновлено 01.01.2020'));
  m = kit.measure(C, () => c.pfSync_(ss));
  assert.strictEqual(m.sheet(PF).writeCells, 1); assert.strictEqual(String(pf.getRange(3, 1).getValue()).slice(0, 19), a3.slice(0, 19));
  // зміст змінився: менше рядків (одне правило більше не виконане): аркуш дорівнює написаному з нуля
  j.getRange(6, 1, 1, 5).setValues([['', '', '', '', '']]);
  m = kit.measure(C, () => c.pfSync_(ss));
  assert.strictEqual(m.out, true); assert.ok(m.sheet(PF).writes > 0);
  const second = all();
  assert.ok(second !== first && !/Хмарне сховище/.test(second) && /Оренда тест/.test(second), 'рядок прибрано');
  pf.getRange(4, 1, pf.getLastRow(), 10).clearContent();
  c.pfSync_(ss);
  assert.strictEqual(all(), second, 'те саме, що написане з нуля');
  assert.strictEqual(kit.measure(C, () => c.pfSync_(ss)).sheet(PF).writes, 0);
});

t('синхронізація планів: шапка «Регулярних» читається раз (було понад десять читань по одній клітинці); удруге «План і факт» не пишеться', () => {
  const env = setup(), c = env.ctx, C = env.C, ss = env.ss, reg = ss.getSheetByName('Регулярні');
  const free = 5 + reg.getRange('A5:A54').getValues().findIndex(x => !x[0]);
  reg.getRange('A' + free + ':I' + free).setValues([['Хмарне сховище', 'Підписки', 340, 22, 'щомісяця', '', '', '', 'так']]);
  c.regPlansSync_(ss);
  const m = kit.measure(C, () => c.regPlansSync_(ss));
  assert.ok(m.sheet('Регулярні').readOne <= 4, 'читань «Регулярних» по одній клітинці: ' + m.sheet('Регулярні').readOne);
  assert.strictEqual(m.sheet(PF).writes, 0);
  assert.strictEqual(K(c, 'REG_SHAPE_'), null, 'після синхронізації пам\'ять про будову скинуто');
  assert.strictEqual(c.regIsX_(reg), true); assert.strictEqual(c.regHasFlex_(reg), true);
  reg.getRange(4, 11).setValue('не той заголовок');
  assert.strictEqual(c.regIsX_(reg), false, 'поза синхронізацією шапка читається щоразу');
});

t('скасування чи заміна без onEdit (onChange: EDIT, OTHER): позначка, найближчий запуск звіряє копію; саме оформлення: без позначки', () => {
  const env = setup(), c = env.ctx, dp = env.docProps, C = env.C, j = env.ss.getSheetByName('Журнал');
  const at = facts(env, [[-3, 120, 'Продукти', 'TECHNOMIX'], [-1, 80, 'Продукти', 'HOMEMAX']]);
  dp.setProperty('lastEdit', String(Date.now() - 2 * MIN));
  c.mbsTick();
  const tick = () => kit.measure(C, () => c.mbsTick()), mark = () => Number(dp.getProperty('jdirty'));
  calm(env);
  assert.strictEqual(tick().sheet('Журнал').readCells, 0);
  // оформлення значень не міняє
  let was = mark();
  c.mbsChange({ changeType: 'FORMAT' });
  assert.strictEqual(mark(), was, 'FORMAT: без позначки');
  assert.strictEqual(tick().sheet('Журнал').readCells, 0);
  // значення змінилось без onEdit (як після Ctrl+Z): onChange ставить позначку, запуск оновлює копію
  const row = c.readJournal_(env.ss).find(o => o.d === 'HOMEMAX').row;
  j.getRange(row, 2).setValue(95);
  ['EDIT', 'OTHER'].forEach(type => {
    calm(env); was = mark();
    c.mbsChange({ changeType: type });
    assert.ok(mark() > was, type + ': позначка');
    assert.ok(checked(tick()), type + ': звірено');
    assert.deepStrictEqual(shadowRows(env), journalEnc(env), 'копія дорівнює журналу');
  });
  assert.ok(shadowRows(env).some(x => x.indexOf('HOMEMAX') >= 0 && x.indexOf('95') >= 0), 'нова сума в копії');
  assert.ok(at >= 5);
});

t('чужа таблиця: позначки немає, нічого не змінено', () => {
  const env = makeEnv({}); env.ss.insertSheet('Аркуш1').getRange('A1').setValue('чужі дані');
  assert.strictEqual(env.ctx.quietOk_(), false); assert.strictEqual(env.ctx.menuOk_('тест'), false);
  assert.strictEqual(Object.keys(env.docProps.getProperties()).length, 0);
});

console.log(n + ' tests passed');
