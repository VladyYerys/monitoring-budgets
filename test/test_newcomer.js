// Перші хвилини нової людини (0.6.0): перший клік у копії шаблону, екран дозволів Google, коротке меню, текст для підтримки, оновлення з гілки stable.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock'), kit = require('./perfkit');
const K = (c, s) => vm.runInContext(s, c);
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const eq = (a, b, m) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), m);

function built(opts) { const env = makeEnv(opts || {}); env.ss.insertSheet('Аркуш1'); env.ctx.setupTemplate(); return env; }
/** «Зробити копію»: аркуші ті самі; властивості документа, токени й розклади не копіюються. */
function copyOf(env) {
  Object.keys(env.docProps.getProperties()).forEach(k => env.docProps.deleteProperty(k)); Object.keys(env.userProps.getProperties()).forEach(k => env.userProps.deleteProperty(k));
  env.triggers.length = 0; env.calls.dialogs.length = 0; env.calls.fetch.length = 0; K(env.ctx, 'MODS_CACHE_ = null; NT_CACHE_ = null; FSEP_ = null');
  return env;
}
const snap = env => JSON.stringify(env.ss.getSheets().map(s => [s.getName(), Array.from(s.cells.entries())]));
const steps = env => JSON.parse(env.docProps.getProperty('schema_last')).steps.filter(x => x.lines[0] !== 'уже було').map(x => x.v);   // лише ті, що справді щось робили

t('перший клік у копії шаблону: лише розклади й захист; жоден старий крок не повторюється, аркуші не міняються, копії на Диск і повідомлень немає; одразу панель', () => {
  const env = copyOf(built()), c = env.ctx, before = snap(env);
  c.onOpen();
  c.startWizard();
  eq(steps(env), [4]); eq([env.files.length, env.calls.dialogs.length, env.calls.fetch.length], [0, 0, 0]);
  assert.strictEqual(snap(env), before, 'жодної клітинки');
  eq(env.triggers.map(x => x.getHandlerFunction()).sort(), ['mbsBackup', 'mbsChange', 'mbsEdit', 'mbsTick']);
  assert.ok(env.calls.sidebars.length === 1 && env.calls.sidebars[0].t === '🚀 Підключення');
  eq(env.docProps.getProperty('schema_v'), String(c.schemaLast_()));
  eq([c.modOn_('tg'), c.modOn_('fop'), c.modOn_('credit')], [true, false, true], 'модулі: як у шаблоні');
  K(c, 'STEPS').forEach(s => assert.strictEqual(!!s.done(env.ss), true, 'крок ' + s.v + ' зроблено'));
  c.startWizard(); eq(steps(env), [], 'удруге нічого'); eq(c.schemaTick_(env.ss), false);
});

t('копія, у якій бракує нового кроку: робиться лише він, без копії на Диск; копія шаблону до 0.6.0 (без позначки): як раніше, з копією; таблиця з даними: перед кроком копія є', () => {
  const env = built(), set = env.ss.getSheetByName('Налаштування'), x = JSON.parse(set.getRange('B40').getValue());
  eq([x.v, x.f.reg_ex, x.f.grace_rule, x.f.hints_v56], [env.ctx.schemaLast_(), '1', '1', '1']);
  env.ss.getSheetByName('🔔 Сповіщення').getRange('B2').clearDataValidations().setValue(''); set.getRange('B40').setValue(JSON.stringify({ v: 57, f: x.f }));
  copyOf(env); env.ctx.startWizard();
  eq([steps(env), env.files.length], [[4, 58], 0]);
  const old = built(); old.ss.getSheetByName('Налаштування').getRange('B40').setValue(''); copyOf(old); old.ctx.startWizard();
  assert.ok(steps(old).length > 10 && old.files.length === 1, 'без позначки: старий шлях');
  assert.ok(/^\{"v":\d+/.test(old.ss.getSheetByName('Налаштування').getRange('B40').getValue()), 'далі позначка є');
  const own = built(); own.ss.getSheetByName('🔔 Сповіщення').getRange('B2').clearDataValidations().setValue(''); own.docProps.setProperty('schema_v', '57');
  eq(own.ctx.schemaTick_(own.ss), true); eq(own.files.length, 1, 'ваша таблиця: копія перед змінами, як завжди');
  ['', 'текст', '{"v":-1}', '{"v":999,"f":{}}', '[]'].forEach(bad => { const e = built(); copyOf(e); e.ss.getSheetByName('Налаштування').getRange('B40').setValue(bad); assert.strictEqual(e.ctx.copyAdopt_(e.ss, e.docProps), false, bad); });
});

t('шаблон зібрали в грудні, копію зробили в лютому: облік з 1 лютого, «ФОП» одразу на новому році; у копії вашої таблиці з записами дата лишається', () => {
  const at = k => Date.parse(k + 'T12:00:00+02:00'), start = env => env.ctx.startKey_(env.ss);
  const mk = rows => { const env = makeEnv({}); kit.freeze(env, at('2026-12-28')); env.ss.insertSheet('Аркуш1'); env.ctx.setupTemplate(); if (rows) env.ss.getSheetByName('Журнал').getRange('A5:C5').setValues([[new Date(at('2026-12-20')), 90, 'Продукти']]);
    copyOf(env); kit.freeze(env, at('2027-02-03')); env.ctx.startWizard(); return env; };
  const env = mk(false), f = env.ss.getSheetByName('ФОП');
  eq(start(env), '2027-02-01'); eq(steps(env), [4]);
  f.getRange('A14:E14').setValues([['Я', '2', '', 'так', 'так']]); env.ctx.cnMod_(env.ss, 'fop', true); env.ctx.modulesApply_(env.ss, false);
  eq(f.getRange('B20').getValue(), 2027);
  assert.ok(env.ctx.readJournal_(env.ss).some(o => o.d === '[ФОП] Я: ЄП за лютий 2027' && o.b === 1909.2), 'плани за ставкою 2027');
  eq(start(mk(true)), '2026-12-01');
});

t('дозволи Google: зняли галочку: пояснення словами й екран згоди, таблицю не чіпаємо; дали все: панель; знято саме «вікна»: просте повідомлення; «🩺 Стан таблиці» теж каже', () => {
  const env = copyOf(built({ noScopes: ['drive', 'script.scriptapp'] })), c = env.ctx, before = snap(env);
  c.startWizard();
  const h = env.calls.dialogs.pop().html;
  assert.ok(/Google дав не всі дозволи/.test(h) && /Google Диск: нічні копії/.test(h) && /Робота без вас: імпорт за розкладом/.test(h) && !/Календар/.test(h) && /href="https:\/\/accounts\.google\.com\/consent/.test(h), h);
  eq([snap(env) === before, env.triggers.length, (env.calls.sidebars || []).length, env.docProps.getProperty('schema_v')], [true, 0, 0, null], 'нічого не почато');
  env.opts.noScopes = ['spreadsheets']; c.startWizard(); assert.ok(/Google Таблиці: сама ця таблиця/.test(env.calls.dialogs.pop().html), 'немає навіть доступу до таблиці: теж пояснення, а не помилка');
  env.opts.noScopes = []; c.startWizard(); eq(env.calls.sidebars.length, 1);
  env.opts.noScopes = ['calendar']; c.tableStatus(); assert.ok(/Google дав не всі дозволи<\/b>: бракує Google Календар/.test(env.calls.dialogs.pop().html));
  const ui = copyOf(built()); ui.opts.noScopes = ['script.container.ui']; ui.calls.alerts.length = 0; ui.ctx.startWizard();
  assert.ok(ui.calls.alerts.length === 1 && /Вікна й бічна панель/.test(ui.calls.alerts[0][1]) && /https:\/\/accounts\.google\.com/.test(ui.calls.alerts[0][1]), JSON.stringify(ui.calls.alerts));
});

t('меню: угорі три пункти, решта в «🧰 Ще»; кожен пункт має свою функцію, жоден не загубився', () => {
  const env = built(), c = env.ctx, tree = [];
  const mk = title => { const m = { title: title, list: [], addItem: (a, f) => (m.list.push([a, f]), m), addSeparator: () => m, addSubMenu: s => (m.list.push(s), m), addToUi: () => tree.push(m) }; return m; };
  c.SpreadsheetApp.getUi = () => ({ createMenu: mk });
  c.onOpen();
  const top = tree[0].list;
  eq(top.map(x => x.title || x[0]), ['🚀 Підключення', '🏦 Імпорт з банку зараз', '🩺 Стан таблиці', '🧰 Ще']);
  const all = m => m.list.reduce((a, x) => a.concat(x.title ? all(x) : [x[1]]), []), fns = all(tree[0]);
  assert.ok(fns.every(f => typeof c[f] === 'function'), fns.join(', '));
  ['startWizard', 'sortNow', 'importNow', 'monoPeriodNow', 'importStatements', 'monoRawNow', 'confirmDrafts', 'regularNow', 'historyMonthNow', 'backupNow', 'wipeNow', 'demoAdd', 'demoClear', 'telegramMorningNow', 'telegramTestNow',
    'weeklyNow', 'monthNow', 'telegramPicsNow', 'advisorNow', 'advisorSnapshotNow', 'tableStatus', 'modulesNow', 'startNow', 'versionNow', 'migrateFromOld', 'schemaUpdateNow', 'supportAuthor'].forEach(f => assert.ok(fns.indexOf(f) >= 0, f));
  // шляхи в підказках: пункти з «Ще» названо повністю
  const src = require('./source').FILES.filter(f => !/90_Menu/.test(f.name)).map(f => f.text).join('\n');
  ['🛠 Оновлення таблиці → ', '📨 Telegram зараз → ', '🤖 Радник Gemini → '].forEach(p => assert.strictEqual(src.indexOf('«' + p), -1, p));
});

t('«📋 Скопіювати для підтримки»: версії, розклади, модулі, помилки й кількості; без сум, назв, карток, токенів, пошти', () => {
  const env = built(), c = env.ctx, D = k => env.Utilities.parseDate(k, 'Europe/Kiev', 'yyyy-MM-dd'), TOKEN = 'uSecret' + 'k'.repeat(30);
  env.userProps.setProperties({ mono_token: TOKEN, tg_token: '123456:' + 'Z'.repeat(35), tg_chat: '987654321', tg_bot: 'my_secret_bot' });
  c.modSet_(env.ss, 'fop', true); env.ss.getSheetByName('ФОП').getRange('A14:E14').setValues([['Соломія', '2', '', 'так', 'так']]);
  c.accEnsure_(env.ss, { key: 'mono:x1', name: 'Mono Platinum *4321', bank: 'Mono', kind: 'основна картка' });
  env.ss.getSheetByName('Регулярні').getRange('A6:I6').setValues([['Оренда на Липовій', 'Оренда житла', 13579, 3, 'щомісяця', '', '', '', 'так']]);
  env.ss.getSheetByName('Журнал').getRange('A5:E5').setValues([[D('2026-12-03'), 13579, 'Оренда житла', 'пані Зоряні', '✅ факт']]);
  const chk = env.ss.getSheetByName('Перевірка'); chk.put(5, 2, 24680, chk.cell(5, 2).f); chk.put(5, 4, 'ПЕРЕВІРИТИ', chk.cell(5, 4).f);
  env.docProps.setProperties({ bank_last_error: 'Mono Platinum *4321: Mono відповів 429, рядок «Оренда на Липовій» 13 579,50 ₴, лист на zoriana@example.com, токен ' + TOKEN, bank_last_error_at: '2027-01-01T10:00:00Z',
    schema_fail: JSON.stringify({ to: 58, msg: 'крок 58 «Соломія»: немає аркуша «Журнал»' }), nt_last: '26.12 07:03 ✅ графік · 🌅 Ранковий підсумок',
    imp_hist: JSON.stringify([{ t: '2026-12-26T06:45:00Z', ok: true, msg: '' }, { t: '2026-12-26T10:45:00Z', ok: false, msg: 'адреса https://api.monobank.ua/x/' + TOKEN }]) });
  c.importTriggers_('Europe/Kiev');
  const s = c.supportText_(env.ss);
  [TOKEN, 'ZZZZ', '987654321', 'my_secret_bot', 'Соломія', '4321', 'Липовій', 'Зоряні', '13579', '13 579', '24680', 'example.com', 'api.monobank'].forEach(x => assert.ok(s.indexOf(x) < 0, '«' + x + '» у тексті:\n' + s));
  assert.ok(/^Monitoring Budgets \d+\.\d+\.\d+, таблиця \d+ з \d+, /.test(s) && /mbsImport 4/.test(s) && /\+fop/.test(s) && /відповів 429/.test(s) && /немає аркуша «Журнал»/.test(s) && /Mono так, Приват ні, рахунків у таблиці 1/.test(s) &&
    /Картинка о 7:00/.test(s) && /журнал 1 з 3000/.test(s) && /✓; .* ✗/.test(s), s);
  c.tableStatus();
  const h = env.calls.dialogs.pop().html;
  assert.ok(h.indexOf('📋 Скопіювати для підтримки') >= 0 && h.indexOf('📋 Скопіювати') < h.indexOf('🛠 Версія') && /<textarea id="sup"/.test(h) && !/<\/textarea>[^<]*<\/textarea>/.test(h), 'кнопка зверху');
});

t('нова версія: у таблиці одна підказка на версію; виправлено помилку в сумах: щоразу, доки не оновитесь, у «Стані» першим рядком і раз під ранковою картинкою; старіші за below не лякаємо', () => {
  const copy = 'https://docs.google.com/spreadsheets/d/' + 'X'.repeat(30) + '/copy';
  const mk = body => { const env = built({ mono: url => (/version\.json$/.test(url) ? { code: 200, body: Object.assign({ copy: copy, notes: ['дрібне'] }, body) } : { code: 404, body: '' }) }); env.toasts = []; env.ss.toast = (m, h) => env.toasts.push(h + ' ' + m); return env; };
  const a = mk({ version: '9.1.0', critical: null });
  a.ctx.verCheck_(true); a.ctx.onOpen(); a.ctx.onOpen();
  eq(a.toasts.filter(x => /Нова версія/.test(x)), ['🆕 Нова версія Вийшла версія 9.1.0. Як оновитись: «🩺 Стан таблиці».'], 'раз');
  eq(a.ctx.quietTail_(a.ss, () => null, a.ctx.todayKey_(a.ss)), '', 'звичайна версія: під картинкою тиша');
  const b = mk({ version: '9.1.0', critical: { below: '9.0.5', text: 'суму «з ліміту» в місяцях' } }), c = b.ctx;
  c.verCheck_(true); c.onOpen(); c.onOpen();
  eq(b.toasts.filter(x => /⚠️ Оновіть шаблон/.test(x)).length, 2); assert.ok(/знайшли й виправили суму «з ліміту» в місяцях/.test(b.toasts[0]), b.toasts[0]);
  assert.ok(/^⚠️ <b>Оновіть шаблон<\/b>: у вашій версії/.test(c.verLines_(b.ss, false)[0]));
  const day = c.todayKey_(b.ss);
  assert.ok(/⚠️ Оновіть шаблон: у вашій версії виправили суму/.test(c.quietTail_(b.ss, () => null, day))); eq(c.quietTail_(b.ss, () => null, day), '', 'раз на версію');
  const d = mk({ version: '9.1.0', critical: { below: '0.0.1', text: 'щось давнє' } }); d.ctx.verCheck_(true);
  assert.strictEqual(d.ctx.verCritical_(JSON.parse(d.docProps.getProperty('ver_info'))), null, 'у вашій версії цієї помилки вже немає');
  const e = mk({ version: '9.1.0', critical: { below: 'x', text: '<b>' } }); eq(e.ctx.verCheck_(true).critical, null);
});

console.log(n + ' tests passed');
