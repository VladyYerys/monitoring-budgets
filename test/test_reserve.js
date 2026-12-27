// «🛟 Запас» (0.10.0): сюрприз оплачує запас, а не ціль; непланове ввечері, питання п'ятниці, день доходу, правило поділу.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock'), kit = require('./perfkit');
const K = (c, s) => vm.runInContext(s, c);
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const TZ = 'Europe/Kiev', GOAL = '🎯 Мої цілі', FACT = '✅ факт', DRAFT = '🏦 чернетка', BOT = '123456789:' + 'A'.repeat(35);
const eq = (a, b, m) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), m), sp = s => String(s === null || s === undefined ? '' : s).replace(/\u00a0/g, ' ');
const at = (k, hm) => Date.parse(k + 'T' + (hm || '10:00') + ':00+02:00');
const BASE = [['Зарплата тест', 'Зарплата', 31000, 7, 'щомісяця'], ['Аванс тест', 'Зарплата', 26000, 22, 'щомісяця'], ['Оренда тест', 'Оренда житла', 14300, 3, 'щомісяця'], ['Їжа тест', 'Продукти', 17400, 1, 'щомісяця', '', '', '', 'так', '', 'бюджет на місяць']];
const CASA = ['Каса', 'Кредит / розстрочка', 1100, 25, 'щомісяця', '2027-02-25', '', '', 'так', '', 'розстрочка', 6600, 130];
let id = 0;
function setup(o) {
  o = o || {};
  const env = makeEnv({ promptText: BOT, mono: (url, q) => {
    const m = url.match(/api\.telegram\.org\/bot[^/]+\/(\w+)/); if (!m) return { code: 404, body: 'no' };
    const b = typeof q.payload === 'string' ? JSON.parse(q.payload) : null; env.tg.push([sp(b && b.text), b && b.disable_notification]);
    return { code: 200, body: { ok: true, result: m[1] === 'getUpdates' ? [] : {} } };
  } });
  env.tg = []; env.D = k => env.Utilities.parseDate(k + ' 00:00:00', TZ, 'yyyy-MM-dd HH:mm:ss');
  kit.freeze(env, at(o.at || '2027-03-10')); env.ss.insertSheet('Аркуш1'); env.ctx.setupTemplate();
  env.ss.getSheetByName('Налаштування').getRange('B4').setValue(env.D('2026-12-01'));
  const reg = env.ss.getSheetByName('Регулярні');
  reg.getRange(5, 1, 50, 9).setValues(Array.from({ length: 50 }, () => Array(9).fill('')));
  BASE.concat(o.reg || []).forEach((x, i) => { const r = x.concat(Array(16 - x.length).fill('')).map(v => (/^\d{4}-\d\d-\d\d$/.test(v) ? env.D(v) : v)); if (r[8] === '') r[8] = 'так'; reg.getRange(5 + i, 1, 1, 9).setValues([r.slice(0, 9)]); reg.getRange(5 + i, 11, 1, 6).setValues([r.slice(10, 16)]); });
  if (o.jars) reg.getRange(17, 23, o.jars.length, 4).setValues(o.jars);
  if (o.bot) env.userProps.setProperties({ tg_token: BOT, tg_chat: '77' });
  if (o.goal !== false) { const g = G(env), L = GL(env); g.getRange(L.name, 2).setValue('Море'); g.getRange(L.sum, 2).setValue(180000); if (o.goalJar) g.getRange(L.jar, 2).setValue(o.goalJar); }
  put(env, o.rows || []);
  Object.keys(o.res || {}).forEach(k => edit(env, k, o.res[k]));
  sync(env); env.tg.length = 0;
  return env;
}
const G = env => env.ss.getSheetByName(GOAL), GL = env => K(env.ctx, 'GL');
const edit = (env, k, v) => { const c = G(env).getRange(GL(env)[k], 2); c.setValue(v); env.ctx.mbsEdit({ range: c, source: env.ss }); kit.recalc(env); };
const sync = env => { env.ctx.regPlansSync_(env.ss); kit.recalc(env); env.ctx.goalSync_(env.ss, null, { force: true }); };
/** Рядки журналу з банку: [дата, сума зі знаком, категорія, опис, статус] */
function put(env, rows) {
  const j = env.ss.getSheetByName('Журнал'), v = j.getRange(5, 1, 200, 5).getValues(); let r = 5 + v.findIndex((x, i) => v.slice(i).every(y => y.every(z => z === '')));
  rows.forEach(x => { j.getRange(r, 1, 1, 5).setValues([[env.D(x[0]), Math.abs(x[1]), x[2], x[3], x[4] || FACT]]); j.getRange(r, 25, 1, 4).setValues([['r' + (++id), x[3], x[1], 5999]]); r++; });
  kit.recalc(env);
}
const say = env => sp(G(env).getRange(GL(env).resSay, 1).getValue()), state = env => JSON.parse(env.docProps.getProperty('goal_state')), calc = env => G(env).getRange(GL(env).calc, 1, 9, 2).getValues().filter(r => r[0]).map(r => [r[0], r[1]]);
const eve = (env, k, hm) => { kit.freeze(env, at(k, hm || '20:05')); env.tg.length = 0; env.ctx.eveningIfDue_(env.ss); return env.tg.map(x => x[0]); };
// звичне: транспорт щомісяця ≈ 900; подарунки й техніка ні
const USUAL = [['2027-01-10', -910, 'Транспорт', 'BUS'], ['2027-02-10', -870, 'Транспорт', 'BUS'], ['2027-01-12', -4300, 'Продукти', 'NOVA'], ['2027-02-12', -4100, 'Продукти', 'NOVA']];
const RES = { resHave: 4300, resPer: '1 100', resGoal: '15 тис' };

t('не вписано: нічого не змінюється: ні дата, ні «Як рахуємо», ні повідомлення; блок каже, навіщо він', () => {
  const env = setup({ bot: true, rows: USUAL.concat([['2027-03-10', -1640, 'Техніка', 'TECH']]) }); assert.ok(/^Подарунок, ліки, поломка: їх оплачує запас, а не ціль\./.test(say(env)));
  eq([calc(env).some(r => r[0] === 'У запас'), state(env).res, eve(env, '2027-03-10')], [false, null, []]);
});

t('щомісяця в запас, доки не зібрано: на ціль йде менше, далі ця сума вільна; зібрали: «Запас повний»; суми словами стають числом', () => {
  const clean = setup(), env = setup({ res: RES }), L = GL(env); eq(['resHave', 'resPer', 'resGoal', 'resRule'].map(k => G(env).getRange(L[k], 2).getValue()), [4300, 1100, 15000, 'борг 50 %, запас 25 %, собі 25 %']);
  eq(calc(env).slice(-2), [['У запас', -1100], ['Лишається', 24200]]); assert.ok(state(env).date > state(clean).date);
  const m = env.ctx.goalRun_(env.ctx.goalFacts_(env.ss), null, null).months.map(x => [x.ym, x.free]); eq([m[0], m[9], m[10]], [['2027-04', 24200], ['2028-01', 24200], ['2028-02', 25300]], '(15000 − 4300) ÷ 1100 = 10 місяців');
  eq(say(env), 'Зібрано 28 %, повний у січні 2028. Поза планом цього місяця нічого.'); edit(env, 'resHave', 15000); eq([say(env), calc(env).some(r => r[0] === 'У запас'), state(env).date], ['Запас повний ✓ Поза планом цього місяця нічого.', false, state(clean).date]);
});

t('банка: «Є в запасі» бере таблиця, «Додаю щомісяця» з рядка «Заощаджень» з назвою банки; та сама банка, що й ціль: попередження', () => {
  const env = setup({ jars: [['На непередбачене', 'банка Mono', 2700, '']], reg: [['На непередбачене', 'Заощадження', 900, 8, 'щомісяця']], res: { resJar: 'На непередбачене' } });
  eq([G(env).getRange(GL(env).resHave, 2).getValue(), calc(env).find(r => r[0] === 'У запас')], [2700, ['У запас', -900]]);
  const same = setup({ jars: [['Море 🌴', 'банка Mono', 2700, '']], goalJar: 'Море 🌴', res: { resJar: 'Море 🌴' } }); assert.ok(/^⚠️ Це та сама банка, що й ціль/.test(say(same)));
});

t('непланове: лише незвична категорія без бюджету й плану, від 300 ₴; звична: лише понад свій звичний місяць; чернетка теж; комісії, готівка, матеріали, бюджет і оплата плану ні; повного місяця ще немає: мовчимо', () => {
  const day = '2027-03-10', rows = USUAL.concat([[day, -690, 'Подарунки', 'FLOWERS'], [day, -1640, 'Техніка', 'TECH', DRAFT], [day, -290, 'Розваги', 'KINO'], [day, -840, 'Транспорт', 'BUS'], [day, -2100, 'Транспорт', 'STO'], [day, -3900, 'Продукти', 'NOVA'], [day, -430, 'Комісії й відсотки банку', 'BANK'],
    [day, -900, 'Вивід готівки', 'ATM'], [day, -950, 'Матеріали для роботи', 'TECH'], [day, -1200, '', 'НЕВІДОМО', DRAFT], ['2027-03-03', -14300, 'Оренда житла', 'Олена']]);
  const env = setup({ rows: rows, res: RES }), c = env.ctx, r = c.readJournal_(env.ss), x = c.resCtx_(env.ss, r, day); eq([Object.keys(x.usual).sort(), x.bud], [['Продукти', 'Транспорт'], { 'Продукти': true }]);
  eq(c.resOps_(r, '2027-03-01', day, x).map(o => [o.c, o.b]), [['Транспорт', 2100], ['Техніка', 1640], ['Подарунки', 690]]); eq(c.resOps_(r, '2027-03-01', '2027-03-09', x), []);
  assert.ok(/Поза планом цього місяця: Транспорт 2 100 ₴, Техніка 1 640 ₴, Подарунки 690 ₴\. У запасі бракує 130 ₴\.$/.test(say(env)), say(env));
  const fresh = setup({ rows: [[day, -1640, 'Техніка', 'TECH']], res: RES }); fresh.ss.getSheetByName('Налаштування').getRange('B4').setValue(fresh.D('2027-03-01')); eq([c.resUsual_([], day, '2027-03-01'), fresh.ctx.resOps_(fresh.ctx.readJournal_(fresh.ss), '2027-03-01', day, fresh.ctx.resCtx_(fresh.ss, fresh.ctx.readJournal_(fresh.ss), day))], [null, []]);
});

t('увечері: один тихий рядок, що оплатить запас і скільки переказати; не вистачає: у п\'ятницю оберете; удруге нічого', () => {
  const env = setup({ bot: true, rows: USUAL, res: RES }); put(env, [['2027-03-10', -690, 'Подарунки', 'FLOWERS']]); eq(eve(env, '2027-03-10', '15:00'), []);
  eq(eve(env, '2027-03-10'), ['🛟 Поза планом: Подарунки 690 ₴. Оплатить запас, у ньому 4 300 ₴: перекажіть 690 ₴ на картку. Ціль на місці.']); eq(env.tg[0][1], true); eq([eve(env, '2027-03-10', '21:00'), eve(env, '2027-03-11')], [[], []]);
  put(env, [['2027-03-12', -6400, 'Техніка', 'TECH']]); eq(eve(env, '2027-03-12'), ['🛟 Поза планом: Техніка 6 400 ₴. У запасі 4 300 ₴, бракує 2 100 ₴: звідки взяти, оберете в п\'ятницю.']);
  put(env, [['2027-03-13', -640, 'Подарунки', 'FLOWERS']]); env.ntMode('Тиша'); eq(eve(env, '2027-03-13'), []);
});

t('п\'ятниця: запасу не вистачило: запитання, звідки взяти, три відповіді; відповідь у «Щоденнику цілей»; вистачило: запитання немає', () => {
  const go = have => { const env = setup({ at: '2027-03-17', rows: USUAL.concat([['2027-03-16', -6400, 'Техніка', 'TECH']]), res: Object.assign({}, RES, { resHave: have }) }); kit.freeze(env, at('2027-03-19', '18:05')); env.ctx.mbsTick(); kit.recalc(env); return env; };
  const env = go(4300), L = GL(env), q = G(env).getRange(L.q, 1, K(env.ctx, 'FV_N'), 2).getValues().map((r, i) => [sp(r[0]).replace(/\n/g, ' / '), L.q + i]).filter(r => /Поза планом/.test(r[0]))[0]; eq(q[0], 'Поза планом за тиждень 6 400 ₴ / у запасі бракує 2 100 ₴: звідки взяти?');
  const cell = G(env).getRange(q[1], 2), list = cell.getDataValidation().spec.list; eq([list.length, /^менше на ціль: далі на \d+ (день|дні|днів)$/.test(list[0]), list[1], list[2]], [3, true, 'з найближчого доходу', 'поповню запас наступного місяця']);
  cell.setValue(list[1]); env.ctx.mbsEdit({ range: cell, source: env.ss }); const log = env.ss.getSheetByName('Щоденник цілей').getRange('H2:H20').getValues().map(r => sp(r[0])).filter(Boolean); eq(log, ['Непланове понад запас 2 100 ₴: з найближчого доходу']); eq(JSON.parse(env.docProps.getProperty('five')).short, undefined);
  eq(JSON.parse(go(9000).docProps.getProperty('five')).short, undefined);
});

t('правило поділу: борг найдорожчий, без боргів його частка на ціль; округлення не губить копійки; «не підказувати» і незайманий блок: мовчить', () => {
  const c = makeEnv({}).ctx, s = (sum, rule, debt) => c.resSplit_(sum, rule, debt ? { name: debt } : null, 'Море'), R = 'борг 50 %, запас 25 %, собі 25 %';
  eq([s(4000, R, 'Каса'), s(4000, R), s(4115, R, 'Каса'), s(3000, 'усе на ціль'), s(3000, 'не підказувати'), s(3000, '')], [[[2000, 'на борг «Каса»'], [1000, 'у запас'], [1000, 'собі']], [[2000, 'на ціль «Море»'], [1000, 'у запас'], [1000, 'собі']], [[2060, 'на борг «Каса»'], [1030, 'у запас'], [1025, 'собі']], [[3000, 'на ціль «Море»']], [], []]);
  eq(c.resSplit_(4000, 'ціль 50 %, запас 25 %, собі 25 %', null, ''), [[2000, 'на ціль'], [1000, 'у запас'], [1000, 'собі']]); eq(c.resDebt_([{ kind: 'debt', name: 'A', left: 5000, fee: 0 }, { kind: 'debt', name: 'B', left: 9000, fee: 300 }, { kind: 'debt', name: 'C', left: null, fee: 900 }]).name, 'B');
  const env = setup(); eq(env.ctx.resRead_(env.ss).rule, ''); edit(env, 'resRule', 'усе на ціль'); eq(env.ctx.resRead_(env.ss).rule, 'усе на ціль');
});

t('день доходу, тихо й раз на операцію: зарплата: обов\'язкове, життя, запас, ціль до наступної; неочікуване: за правилом; позика, свої гроші й перший запуск: ні слова', () => {
  const env = setup({ bot: true, reg: [CASA], rows: USUAL, res: RES }), main = env.ss.getSheetByName('Головне'), i = main.getRange('A1:A80').getValues().findIndex(r => r[0] === 'Фокус-період: на кінець за планом'); main.put(1 + i, 2, 9900, '=B');
  const j = env.ss.getSheetByName('Журнал'), go = rows => { put(env, rows); env.ctx.readJournal_(env.ss).forEach(o => { if (o.c === 'Зарплата') j.put(o.row, 18, K(env.ctx, 'MINE_IN'), '=R'); }); env.tg.length = 0; env.ctx.goalSync_(env.ss); return env.tg.map(x => x[0]); };
  eq(go([['2027-03-10', 31000, 'Зарплата', 'ТОВ ТЕСТ']]), ['💰 Прийшло 31 000 ₴. До 22.03: життя 9 491 ₴, запас 440 ₴. На ціль «Море» можна 9 460 ₴.']); eq(env.tg[0][1], true); eq(go([]), [], 'удруге ні');
  eq(go([['2027-03-10', 4000, 'Інші надходження', 'Від: Тітка']]), ['💰 Неочікувані 4 000 ₴. За вашим правилом: 2 000 ₴ на борг «Каса», 1 000 ₴ у запас, 1 000 ₴ собі.']); eq(go([['2027-03-10', 9000, 'Отримано в борг / кредит', 'Кредит'], ['2027-03-10', 2900, 'Переказ з власного рахунку', 'З Білої картки'], ['2027-03-10', 640, 'Інші надходження', 'кешбек'], ['2027-03-02', 4100, 'Інші надходження', 'давнє']]), []);
  const c = env.ctx; eq([c.incText_({ sum: 26000, next: '2027-04-07', must: 14300, life: 8200, res: 1000, free: -900, goal: 'Море' }), c.incText_({ sum: 26000, next: '2027-04-07', must: 0, life: 0, res: 0, free: 40, goal: '' })].map(sp), ['💰 Прийшло 26 000 ₴. До 07.04: обов\'язкове 14 300 ₴, життя 8 200 ₴, запас 1 000 ₴. Бракує 1 900 ₴: «П\'ять хвилин» підкажуть, що перенести.', '💰 Прийшло 26 000 ₴. До 07.04: Рівно впритул.']);
  env.docProps.deleteProperty('inc_told'); eq(go([['2027-03-10', 5100, 'Інші надходження', 'Від: Дядько']]), [], 'перший запуск лише запам\'ятовує');
});

t('заробіток другої роботи ділиться за правилом; місія «доповнити запас», коли є з чого', () => {
  const c = makeEnv({}).ctx; eq(sp(c.workNews_({ name: 'Сайт', mat: 2300, earn: 4600, got: 6900, open: false, rest: 0 }, 0, v => 'Ділимо ' + v + '.')), '🏆 «Сайт»: прийшло 6 900 ₴. Свої назад 2 300 ₴, заробіток 4 600 ₴. Розрахувались повністю. Ділимо 4600.');
  const env = setup({ rows: USUAL, res: RES }), L = GL(env), m = G(env).getRange(L.mis, 1, 6, 2).getValues().map(r => sp(r.join(' '))); assert.ok(m.some(x => /Доповнити запас на 1 100 ₴: у ньому 4 300 ₴ з 15 000 ₴\./.test(x)) && m.some(x => /Наступний сюрприз оплатить він, а не ціль\./.test(x)), m.join('\n'));
  eq(c.fiveResult_({ d: '2027-03-10', act: { res: 1100 }, res: 4300 }, { res: 5400 }, [], '2027-03-17', []), 'у запасі +1 100 ₴ ✓'.replace(/ (?=\d{3}|₴)/g, x => x));
});

t('переставлення будови й «📦 Перенести дані» несуть вписане в запас', () => {
  const env = setup({ res: Object.assign({ resRule: 'усе на ціль' }, RES) }), dst = setup({ goal: false }), L = GL(env), v = e => ['resHave', 'resPer', 'resGoal', 'resRule'].map(k => G(e).getRange(L[k], 2).getValue()); dst.ctx.migrateCore_(env.ss, dst.ss); eq(v(dst), [4300, 1100, 15000, 'усе на ціль']);
  const keep = env.ctx.goalKeep_(G(env)); eq(keep.res, { resHave: 4300, resPer: 1100, resGoal: 15000, resRule: 'усе на ціль' });
});

console.log(n + ' tests passed');
