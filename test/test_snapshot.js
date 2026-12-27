// Фаза 1 оптимізації: знімок зібраного шаблону в test/gasmock.js. setupTemplate() на порожній таблиці збирає шаблон один раз на процес,
// далі кожен тест отримує копію. Тут перевірка самого механізму: копія дорівнює свіжому збиранню клітинка в клітинку (і формат, захист,
// перевірка даних, розклади, властивості), копії незалежні одна від одної, після тих самих дій результат той самий, а знімок
// не береться, коли таблиця вже не порожня чи параметри інші. Повний прогін без знімка: MBS_NO_SNAPSHOT=1 node test/run_all.js
const assert = require('assert'), crypto = require('crypto');
const { makeEnv } = require('./gasmock');
const kit = require('./perfkit');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const TZ = 'Europe/Kiev', OFF = !!process.env.MBS_NO_SNAPSHOT;

const fresh = (opts, at) => { const env = makeEnv(Object.assign({ noSnapshot: true }, opts || {})); if (at) kit.freeze(env, at); env.ss.insertSheet('Аркуш1'); env.ctx.setupTemplate(); return env; };
const quick = opts => { const env = makeEnv(opts || {}); env.ss.insertSheet('Аркуш1'); env.ctx.setupTemplate(); return env; };
// позначки часу (мс, ISO, «дд.мм.рррр гг:хв») різні в кожному збиранні: маскуємо. Хвилини теж: «Оновлено … гг:хв» на «📏 План і факт» і «Старті»
// пишеться раз і лишається, доки зміст той самий, тож копія знімка й свіже збирання можуть припасти на різні хвилини
const HM = /(\d\d\.\d\d(?:\.\d{4})?) \d\d:\d\d/g;
const mask = s => String(s).replace(/\d{13}/g, 'T').replace(/\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z/g, 'ISO').replace(HM, '$1 гг:хв');
/** Відбиток значень і формул аркуша рядок за рядком (без велетенських текстів): дати до дня, позначки часу замасковано. */
function cellsHash(env, sh) {
  const h = crypto.createHash('sha1'), rng = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), Math.max(sh.getLastColumn(), 1)), vals = rng.getValues(), fs = rng.getFormulas();
  const str = x => (Object.prototype.toString.call(x) === '[object Date]' ? 'd' + env.Utilities.formatDate(x, TZ, 'yyyy-MM-dd') : typeof x === 'number' ? (x >= 1e12 && x < 1e13 ? 'T' : 'n' + x) :
    /\d{13}|\dT\d\d:|\d\d\.\d\d(?:\.\d{4})? \d\d:\d\d/.test(x) ? mask(x) : String(x));
  for (let i = 0; i < vals.length; i++) {
    const row = [];
    for (let k = 0; k < vals[i].length; k++) { const f = fs[i][k], x = vals[i][k]; if (f) row.push(k + '=' + f); else if (x !== '' && x !== null && x !== undefined) row.push(k + ':' + str(x)); }
    if (row.length) h.update(i + '|' + row.join('\u0001') + '\n');
  }
  return h.digest('hex').slice(0, 16);
}
/** Увесь стан таблиці одним текстом для порівняння. */
function state(env) {
  const a1 = r => r.getSheet().getName() + '!' + r.getA1Notation(), sorted = o => JSON.stringify(Object.keys(o || {}).sort().map(k => [k, o[k]]));
  const sheets = env.ss.getSheets().map(sh => {
    const dvs = {}; sh.dv.forEach(d => { const k = JSON.stringify([d.spec, d.help || '', !!d.reject, d.getCriteriaType()]); dvs[k] = (dvs[k] || 0) + 1; });
    return [sh.getName(), sh.getMaxRows(), sh.getMaxColumns(), sh.isSheetHidden(), sh.getSheetId(), cellsHash(env, sh), sorted(sh.notes), kit.sha(sorted(sh.fmt)),
      JSON.stringify([sh.merges || [], sh.hidden, sh.hiddenRows || [], sh.groups || [], sh.tab || '', sh.fonts || {}, sh.formats, Array.from(sh.textFmt).sort(), sh.noGrid || false, sh.charts || []]),
      sh.cf.map(r => JSON.stringify(Object.assign({}, r.spec, { ranges: r.getRanges().map(a1) }))), sh.prots.map(p => [p.id, p.type, p.getDescription(), p.warn, p.unprot]), sorted(dvs)];
  });
  const trig = env.triggers.map(x => [x.getHandlerFunction(), x.getUniqueId(), x.spec]);
  return mask(JSON.stringify({ sheets: sheets, active: env.ss.getActiveSheet().getName(), named: Array.from(env.ss.named.keys()), doc: sorted(env.docProps.getProperties()),
    user: sorted(env.userProps.getProperties()), triggers: trig, calls: env.calls }));
}
const diffAt = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return 'перша різниця на ' + i + ': …' + a.slice(Math.max(0, i - 60), i + 80) + '… проти …' + b.slice(Math.max(0, i - 60), i + 80) + '…'; };
const same = (a, b, msg) => assert.ok(a === b, msg + ': ' + (a === b ? '' : diffAt(a, b)));

t('копія знімка дорівнює свіжому збиранню: значення, формули, примітки, формат, захист, перевірка даних, розклади, властивості, вікна', () => {
  const a = fresh(), b1 = quick(), b2 = quick();
  assert.strictEqual(a.snap.how, 'built');
  if (!OFF) { assert.strictEqual(b1.snap.how === 'saved' || b1.snap.how === 'copy', true, b1.snap.how); assert.strictEqual(b2.snap.how, 'copy'); }
  const sa = state(a);
  assert.ok(sa.length > 20000 && a.ss.getSheets().length >= 20, 'стан не порожній: ' + sa.length);
  same(state(b1), sa, 'перше збирання зі знімком');
  same(state(b2), sa, 'копія');
  // об'єкти копії свої: аркуші, діапазони умовного форматування й захист належать цій таблиці
  const j = b2.ss.getSheetByName('Журнал');
  assert.ok(j.cf.length > 0 && j.cf.every(r => r.getRanges().every(x => b2.ss.getSheets().indexOf(x.getSheet()) >= 0)), 'діапазони правил: аркуші цієї таблиці');
  assert.ok(b2.ss.getSheets().every(s => s.getParent() === b2.ss && s.prots.every(p => p.sheet === s)));
  assert.ok(b2.ss.getActiveSheet() === j);
});

t('копії незалежні: зміни в одній (клітинки, дати на місці, аркуші, властивості, розклади, примітки) не видно ні в наступній копії, ні в знімку', () => {
  const b1 = quick(), clean = state(b1), set = b1.ss.getSheetByName('Налаштування'), j = b1.ss.getSheetByName('Журнал');
  const d = set.getRange('B4').getValue();
  assert.strictEqual(Object.prototype.toString.call(d), '[object Date]');
  d.setFullYear(1999);                                                    // дата змінена на місці
  j.getRange('A5:E5').setValues([[new Date(), 123, 'Продукти', 'TECHNOMIX', '✅ факт']]);
  j.getRange('K5').setFormula('=1+1'); j.getRange('A4').setNote('моя примітка');
  j.getRange('C6').setDataValidation(null); j.setConditionalFormatRules([]); j.prots.forEach(p => p.remove());
  b1.ss.deleteSheet(b1.ss.getSheetByName('Дні'));
  b1.docProps.setProperty('schema_v', '1'); b1.userProps.setProperty('x', 'y');
  b1.ctx.ScriptApp.getProjectTriggers().forEach(x => b1.ctx.ScriptApp.deleteTrigger(x));
  b1.calls.dialogs.length = 0;
  b1.ss.createTextFinder('SUMIFS').matchFormulaText(true).replaceAllWith('XSUMIFS');
  assert.ok(state(b1) !== clean);
  const b2 = quick();
  same(state(b2), clean, 'наступна копія чиста');
  assert.strictEqual(b2.ss.getSheetByName('Налаштування').getRange('B4').getValue().getFullYear() !== 1999, true, 'дата в знімку не зіпсована');
});

t('після тих самих дій той самий результат: рядки журналу, правило, синхронізація планів, запуск за розкладом, сортування', () => {
  const act = env => {
    const c = env.ctx, ss = env.ss, j = ss.getSheetByName('Журнал'), reg = ss.getSheetByName('Регулярні');
    const D = k => env.Utilities.parseDate(k, TZ, 'yyyy-MM-dd'), day = d => env.Utilities.formatDate(new Date(Date.now() + d * 86400000), TZ, 'yyyy-MM-dd');
    j.getRange('A5:E7').setValues([[D(day(-3)), 300, 'Продукти', 'TECHNOMIX', '✅ факт'], [D(day(-1)), 140, 'Продукти', 'HOMEMAX', '✅ факт'], [D(day(-2)), 95, '', 'PETHOUSE', '🏦 чернетка']]);
    j.getRange('Y7:AA7').setValues([['s1', 'PETHOUSE', -95]]);
    const free = 5 + reg.getRange('A5:A54').getValues().findIndex(x => !x[0]);
    reg.getRange('A' + free + ':I' + free).setValues([['Хмарне сховище', 'Підписки', 340, 22, 'щомісяця', '', '', '', 'так']]);
    const r = c.regPlansSync_(ss);
    env.docProps.setProperty('lastEdit', String(Date.now() - 100000));
    c.mbsTick();
    env.docProps.deleteProperty('perf');
    return JSON.stringify([r.added, r.updated, r.removed]);
  };
  // свіже збирання живе «на хвилину пізніше» (якщо це не інший день): порівняння не має залежати від хвилини на годиннику
  const b = quick(), b0 = quick(), later = Date.now() + 61000, dayOf = x => b.Utilities.formatDate(new Date(x), TZ, 'yyyy-MM-dd');
  const a = fresh({}, dayOf(later) === dayOf(Date.now()) ? later : 0);
  if (!OFF) assert.strictEqual(b.snap.how, 'copy');
  assert.strictEqual(act(b), act(a));
  same(state(b), state(a), 'після дій');
  assert.ok(state(b) !== state(b0), 'дії справді щось змінили');
});

t('знімок не береться, коли таблиця вже не порожня, параметри інші, інший роздільник формул чи «сьогодні» застигло на іншому дні', () => {
  if (OFF) { assert.strictEqual(quick().snap.how, 'built', 'MBS_NO_SNAPSHOT: завжди справжнє збирання'); return; }
  const month = () => quick().Utilities.formatDate(new Date(), TZ, 'yyyy-MM') + '-01', was = month();
  // чи візьметься знімок, видно ще до збирання: key() дає ключ лише для порожньої таблиці з відомими знімку параметрами
  const key = (prep, opts) => { const env = makeEnv(opts || {}); env.ss.insertSheet('Аркуш1'); prep(env); return env.snap.key(); };
  assert.ok(key(() => {}), 'порожня таблиця: знімок');
  assert.strictEqual(key(env => env.ss.getSheetByName('Аркуш1').getRange('A1').setValue('мої дані')), null, 'є дані');
  assert.strictEqual(key(env => env.ss.getSheetByName('Аркуш1').getRange('A1').setNote('примітка')), null, 'є примітка');
  assert.strictEqual(key(env => env.docProps.setProperty('schema_v', '5')), null, 'є властивості');
  assert.strictEqual(key(env => env.userProps.setProperty('mono_token', 'x')), null);
  assert.strictEqual(key(env => env.ss.insertSheet('Ще один')), null, 'два аркуші');
  assert.strictEqual(key(env => env.ctx.ScriptApp.newTrigger('mbsTick').timeBased().everyMinutes(15).create()), null, 'є розклад');
  assert.strictEqual(key(env => env.ss.toast('x', 'y')), null, 'скрипт уже щось показував');
  assert.strictEqual(key(() => {}, { noSnapshot: true }), null, 'noSnapshot');
  assert.strictEqual(key(() => {}, { docLockBusy: true }), null, 'невідомий знімку параметр: справжнє збирання');
  assert.ok(key(() => {}, { sep: ';' }) !== key(() => {}), 'інший роздільник: інший ключ');
  const dirty = makeEnv({}); dirty.ss.insertSheet('Аркуш1'); dirty.docProps.setProperty('lastEdit', '1'); dirty.ctx.setupTemplate();
  assert.strictEqual(dirty.snap.how, 'built', 'не порожня: справжнє збирання');
  // інший роздільник: свій знімок, формули з «;»
  const semi = quick({ sep: ';' }), semi2 = quick({ sep: ';' }), comma = quick();
  assert.ok(semi.snap.how !== 'copy' || semi2.snap.how === 'copy');
  assert.strictEqual(semi2.snap.how, 'copy');
  const f = e => e.ss.getSheetByName('Журнал').getRange('N5').getFormula();
  assert.ok(f(semi2).indexOf(';') > 0 && f(comma).indexOf(';') < 0 && f(semi2) === f(semi), f(semi2) + ' | ' + f(comma));
  // застигле «сьогодні» (як у test_golden.js): окремий знімок
  const fr = makeEnv({}); kit.freeze(fr, kit.T0); fr.ss.insertSheet('Аркуш1'); fr.ctx.setupTemplate();
  assert.ok(fr.snap.how === 'saved' || fr.snap.how === 'copy');
  const b4 = e => e.Utilities.formatDate(e.ss.getSheetByName('Налаштування').getRange('B4').getValue(), TZ, 'yyyy-MM-dd');
  assert.strictEqual(b4(fr), '2027-03-01'); assert.ok([was, month()].indexOf(b4(comma)) >= 0, 'а без застиглого: перше число справжнього місяця');
});

console.log(n + ' tests passed');
