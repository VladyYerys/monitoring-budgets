// «⏱ П'ять хвилин» (0.8.0; з 1.2.0 лише нове, до п'яти на тиждень): запитання з відповіддю в один дотик, три місії за станом, п'ятниця, відповідь боту цифрою, перемоги, чернетка з категорією одразу факт, крок 60.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock'), kit = require('./perfkit');
const K = (c, s) => vm.runInContext(s, c);
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const TZ = 'Europe/Kiev', GOAL = '🎯 Мої цілі', LOG = 'Щоденник цілей', FACT = '✅ факт', DRAFT = '🏦 чернетка', REG = '🔁 план регулярний', DONE = '☑ план виконано', BOT = '123456789:' + 'A'.repeat(35);
const eq = (a, b, m) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), m);
const sp = s => String(s === null || s === undefined ? '' : s).replace(/\u00a0/g, ' ');
const at = (k, hm) => Date.parse(k + 'T' + (hm || '10:00') + ':00+02:00');
const D = (env, k) => env.Utilities.parseDate(k + ' 00:00:00', TZ, 'yyyy-MM-dd HH:mm:ss');

const PAY = [['Зарплата тест', 'Зарплата', 31000, 7, 'щомісяця'], ['Аванс тест', 'Зарплата', 26000, 22, 'щомісяця'], ['Оренда тест', 'Оренда житла', 14300, 3, 'щомісяця'], ['Комуналка тест', 'Комуналка', 3100, 12, 'щомісяця']];
const debt = (name, amt, day, from, kind, total, fee) => [name, 'Кредит / розстрочка', amt, day, 'щомісяця', from, '', '', 'так', '', kind, total, fee || 0];
const food = v => ['Їжа тест', 'Продукти', v, 1, 'щомісяця', '', '', '', 'так', '', 'бюджет на місяць'];
const SUBS = [['Хмара тест', 'Підписки', 340, 18, 'щомісяця'], ['Кіно тест', 'Підписки', 290, 11, 'щомісяця']];
// журнал: [дата, сума, категорія, коментар, статус, сума з банку, MCC, «чорна діра»]
const OPS = [['2027-03-09', 318, '', 'NOVA TEST', DRAFT, -318, 5411], ['2027-03-08', 95, '', 'NOVA TEST', DRAFT, -95, 5411], ['2027-03-07', 820, '↔ Переказ (уточніть)', 'Переказ на картку · зазвичай: Подарунки (3 з 4)', DRAFT, -820, 4829],
  ['2027-03-05', 700, '', 'Від: Олена Коваленко', DRAFT, 700, 4829], ['2027-03-06', 415, '', 'SLOW TEST · ⏳ в обробці', DRAFT, -415, 5999], ['2027-02-01', 640, '', 'OLD TEST', DRAFT, -640, 5999]];
const EATS = [['2027-02-20', 640, 'Доставка їжі', 'SMACHNO TEST', FACT, -640, 5814, '🛵 Доставка їжі'], ['2027-02-27', 710, 'Доставка їжі', 'SMACHNO TEST', FACT, -710, 5814, '🛵 Доставка їжі'], ['2027-03-02', 590, 'Доставка їжі', 'SMACHNO TEST', FACT, -590, 5814, '🛵 Доставка їжі']];

function setup(o) {
  o = o || {};
  const env = makeEnv({ promptText: BOT, mono: (url, q) => {
    const m = url.match(/api\.telegram\.org\/bot[^/]+\/(\w+)(?:\?(.*))?$/);
    if (!m) return { code: 404, body: 'no' };
    const body = typeof q.payload === 'string' ? JSON.parse(q.payload) : null;
    if (m[1] === 'getUpdates') { env.polls.push(body); return { code: 200, body: { ok: true, result: env.updates.filter(u => !body.offset || u.update_id >= body.offset) } }; }
    env.tg.push({ m: m[1], text: sp(body && body.text), loud: body ? body.disable_notification === false : false });
    return { code: 200, body: { ok: true, result: {} } };
  } });
  env.tg = []; env.polls = []; env.updates = [];
  kit.freeze(env, at(o.at || '2027-03-10'));
  env.ss.insertSheet('Аркуш1'); env.ctx.setupTemplate();
  env.ss.getSheetByName('Налаштування').getRange('B4').setValue(D(env, o.start || '2027-02-15'));
  rules(env, o.reg || PAY.concat(SUBS, [food(22200)]));
  if (o.main) main(env, o.main);
  journal(env, o.rows || []);
  if (o.bot) { env.userProps.setProperties({ tg_token: BOT, tg_chat: '77' }); }
  if (o.goal !== false) goal(env, o.goal || { name: 'Море', sum: 90000 }); else env.ctx.goalSync_(env.ss, null, { force: true });
  return env;
}
function rules(env, list) {
  const sh = env.ss.getSheetByName('Регулярні');
  sh.getRange(5, 1, 50, 9).setValues(Array.from({ length: 50 }, () => Array(9).fill(''))); sh.getRange(5, 11, 50, 6).setValues(Array.from({ length: 50 }, () => Array(6).fill('')));
  list.forEach((x, i) => {
    const row = x.concat(Array(16 - x.length).fill('')).map(v => (/^\d{4}-\d\d-\d\d$/.test(v) ? D(env, v) : v));
    if (row[8] === '') row[8] = 'так';
    sh.getRange(5 + i, 1, 1, 9).setValues([row.slice(0, 9)]); sh.getRange(5 + i, 11, 1, 6).setValues([row.slice(10, 16)]);
  });
}
function main(env, vals) {
  const sh = env.ss.getSheetByName('Головне'), names = sh.getRange(1, 1, 120, 1).getValues().map(x => x[0]);
  Object.keys(vals).forEach(l => { const r = 1 + names.indexOf(l); assert.ok(r > 0, l); sh.put(r, 2, vals[l], sh.cell(r, 2).f); });
}
const J = env => env.ss.getSheetByName('Журнал');
function journal(env, rows) {
  const j = J(env);
  rows.forEach((x, i) => {
    j.getRange(5 + i, 1, 1, 5).setValues([[D(env, x[0]), x[1], x[2], x[3], x[4]]]);
    if (x[5] !== undefined) j.getRange(5 + i, 25, 1, 4).setValues([['b' + i, x[3].split(' · ')[0], x[5], x[6]]]);
  });
  kit.recalc(env);
  rows.forEach((x, i) => { if (x[7]) j.put(5 + i, 16, x[7], '=P'); });
}
const G = env => env.ss.getSheetByName(GOAL), GL = env => K(env.ctx, 'GL');
function goal(env, g) {
  const sh = G(env), L = GL(env);
  Object.keys(g).forEach(k => sh.getRange(L[k], 2).setValue(g[k]));
  env.ctx.goalEdit_({ range: sh.getRange(L.name, 2, L.have - L.name + 1, 1) });
  return env;
}
const edit = (env, r, c, v) => { const cell = G(env).getRange(r, c); cell.setValue(v); env.ctx.mbsEdit({ range: cell, source: env.ss }); kit.recalc(env); };
/** Запитання на аркуші: [текст, відповідь] видимих рядків. */
const asks = env => { const L = GL(env); return G(env).getRange(L.q, 1, K(env.ctx, 'FV_N'), 2).getValues().map((r, i) => [sp(r[0]).replace(/\n/g, ' / '), r[1], G(env).isRowHiddenByUser(L.q + i)]).filter(r => !r[2]).map(r => r.slice(0, 2)); };
const texts = env => asks(env).map(x => x[0]), answer = (env, i, v) => edit(env, GL(env).q + i, 2, v);
const more = env => sp(G(env).getRange(GL(env).more, 1).getValue()), pick = (env, i, v) => edit(env, GL(env).mis + i * 2 + 1, 1, v !== false);
const mis = env => { const L = GL(env); return [0, 1, 2].map(i => [sp(G(env).getRange(L.mis + i * 2, 1).getValue()), sp(G(env).getRange(L.mis + i * 2 + 1, 2).getValue()), G(env).getRange(L.mis + i * 2 + 1, 1).getValue()]); };
const chosen = env => sp(G(env).getRange(GL(env).pick, 1).getValue()), five = env => JSON.parse(env.docProps.getProperty('five')), state = env => JSON.parse(env.docProps.getProperty('goal_state'));
const row = (env, text) => { const v = J(env).getRange(5, 1, 40, 5).getValues(), i = v.findIndex(r => String(r[3]).indexOf(text) === 0); return i < 0 ? null : { r: 5 + i, d: env.Utilities.formatDate(v[i][0], TZ, 'yyyy-MM-dd'), b: v[i][1], c: v[i][2], e: v[i][4] }; };
const decisions = env => env.ss.getSheetByName(LOG).getRange('A2:H20').getValues().filter(r => r[7]).map(r => sp(r[7]));

/* ---------- запитання ---------- */

t('тиждень починається в обраний день і годину; до години ще минулий', () => {
  const c = makeEnv({}).ctx;
  eq([c.fiveWeek_('2027-03-12', 17, 'пт о 18:00'), c.fiveWeek_('2027-03-12', 18, 'пт о 18:00'), c.fiveWeek_('2027-03-13', 1, 'пт о 18:00'), c.fiveWeek_('2027-03-18', 23, 'пт о 18:00')], ['2027-03-05', '2027-03-12', '2027-03-12', '2027-03-12']);
  eq([c.fiveWeek_('2027-03-14', 19, 'нд о 19:00'), c.fiveWeek_('2027-03-13', 10, 'сб о 11:00'), c.fiveWeek_('2027-03-12', 0, 'без нагадування'), c.fiveWeek_('2027-03-12', 18, 'щось')], ['2027-03-14', '2027-03-06', '2027-03-12', '2027-03-12']);
});

t('запитання за важливістю: план з минулою датою, операції без категорії (той самий магазин одним рядком, люди окремо, звична категорія підказкою); давніші за 14 днів чекають у «Журналі»; чого бракує в боргах, тут не питають', () => {
  const env = setup({ reg: PAY.concat([debt('Ноутбук', 3900, 17, '2026-11-17', 'розстрочка', '', 190), food(17000)]), rows: OPS.concat([['2027-03-04', 3670, 'Комуналка', '[Регулярний] Комуналка тест: 03.2027 · ◔ сплачено', REG]]) });
  eq(texts(env), ['«Комуналка тест» / план 04.03 · 3 670 ₴: сплачено?', 'Переказ на картку / 07.03 · 820 ₴ / зазвичай: Подарунки', 'Від: Олена Коваленко / 05.03 · +700 ₴', 'SLOW TEST / 06.03 · 415 ₴', 'NOVA TEST / 2 рази · 413 ₴']);
  eq(more(env), 'Відповідь у жовтій клітинці, решту зробить таблиця.');
  const L = GL(env), dv = i => G(env).getRange(L.q + i, 2).getDataValidation(); eq(dv(0).spec.list, ['вже сплачено', 'перенести на тиждень']);
  const out = dv(1).spec.list, inc = dv(2).spec.list; eq([['Продукти', 'Переказ між своїми рахунками', 'Зарплата', '↔ Переказ (уточніть)'].map(x => out.indexOf(x) >= 0), inc.indexOf('Зарплата') < inc.indexOf('Продукти'), inc.indexOf('Продукти') > 0], [[true, true, false, false], true, true], 'списання: без надходжень; надходження: спершу вони');
  eq(sp(G(env).getRange('A6').getValue()), 'Дата неточна: у 1 покупки бракує суми. Допишіть на «💳 Платежі», угорі.');
});

t('покупці бракує суми: на вкладці з ціллю лише один рядок про це; дописали на «Платежах»: рядок зник, дата вже не «не пізніше, ніж»', () => {
  const env = setup({ reg: PAY.concat([debt('Ноутбук', 3900, 17, '2026-11-17', 'розстрочка', '', 190), food(17000)]) }); eq(texts(env), []);
  assert.ok(/^Не пізніше, ніж/.test(G(env).getRange('A2').getValue())); eq(state(env).noEnd, ['Ноутбук']); env.ctx.regPlansSync_(env.ss);
  const P = env.ss.getSheetByName('💳 Платежі'), r = K(env.ctx, 'PL').g.fill.first, c = P.getRange(r, 2); c.setValue('лишилось 7 800'); env.ctx.mbsEdit({ range: c, source: env.ss, value: 'лишилось 7 800' }); env.ctx.regPlansSync_(env.ss); kit.recalc(env);
  eq([env.ss.getSheetByName('Регулярні').getRange('R9').getValue(), JSON.parse(env.docProps.getProperty('reg_bank'))['Ноутбук'].v, G(env).getRange('A6').getValue(), state(env).noEnd], [7800, 7800, '', []]);
  assert.ok(!/Не пізніше/.test(G(env).getRange('A2').getValue()) && more(env) === '✓ Нового немає.', G(env).getRange('A2').getValue() + more(env));
});

t('операція без категорії: вибрали, і в журналі категорія й «✅ факт» (на всі покупки цього магазину), правило на майбутнє; «⏳ в обробці» лишається чернеткою; B35 «ні»: чернеткою теж', () => {
  const env = setup({ rows: OPS }); eq(texts(env).slice(-1), ['NOVA TEST / 2 рази · 413 ₴']);
  answer(env, 3, 'Продукти');
  eq([row(env, 'NOVA').c, row(env, 'NOVA').e, J(env).getRange('C6').getValue(), J(env).getRange('E6').getValue()], ['Продукти', FACT, 'Продукти', FACT]);
  eq(asks(env)[3], ['✓ NOVA TEST / Продукти', 'Продукти'], 'рядок не тікає з-під пальця');
  assert.ok(env.ss.getSheetByName('Правила').getRange('A5:E200').getValues().some(r => /✨/.test(r[0]) && /NOVA TEST/i.test(r[1]) && r[4] === 'Продукти'), 'пропозиція правила');
  answer(env, 2, 'Техніка'); eq([row(env, 'SLOW').c, row(env, 'SLOW').e], ['Техніка', DRAFT]);
  assert.ok(env.triggers.some(x => x.getHandlerFunction() === 'mbsSoon'), 'журнал упорядкується за хвилину');
  const off = setup({ rows: OPS }); off.ss.getSheetByName('Налаштування').getRange('B35').setValue('ні'); answer(off, 3, 'Продукти'); eq([row(off, 'NOVA').c, row(off, 'NOVA').e], ['Продукти', DRAFT]);
});

t('план з минулою датою: «вже сплачено» закриває, «на тиждень» і «після зарплати» переносять', () => {
  const plan = [['2027-03-04', 3670, 'Комуналка', '[Регулярний] Комуналка тест: 03.2027 · ◔ сплачено', REG], ['2027-03-06', 1430, 'Подарунки', 'подарунок', 'план'], ['2027-03-22', 26000, 'Зарплата', '[Регулярний] Аванс тест: 03.2027', REG]];
  const mk = () => { const env = setup({ rows: plan, goal: false }); J(env).put(7, 18, 'мої +', '=R'); env.ctx.goalSync_(env.ss, null, { force: true }); return env; };
  let env = mk(); eq(texts(env), ['«Комуналка тест» / план 04.03 · 3 670 ₴: сплачено?', '«подарунок» / план 06.03 · 1 430 ₴: сплачено?']);
  answer(env, 0, 'вже сплачено'); eq(row(env, '[Регулярний] Комуналка').e, DONE);
  answer(env, 1, 'перенести на тиждень'); eq([row(env, 'подарунок').d, row(env, 'подарунок').e], ['2027-03-17', 'план']);
  eq([more(env), texts(env)], ['✓ Нового немає.', ['✓ «Комуналка тест» / виконано', '✓ «подарунок» / перенесено на 17.03']], 'відповіли на все: результат видно, доки не перераховано');
  kit.freeze(env, at('2027-03-10', '10:20')); env.ctx.goalSync_(env.ss); eq(texts(env), []);
  const MINE = K(env.ctx, 'MINE_IN'); env = mk(); J(env).put(7, 18, MINE, '=R'); env.ctx.goalSync_(env.ss, null, { force: true });
  eq(G(env).getRange(GL(env).q, 2).getDataValidation().spec.list, ['вже сплачено', 'перенести на тиждень', 'після зарплати 22.03']); answer(env, 1, 'після зарплати 22.03'); eq(row(env, 'подарунок').d, '2027-03-22');
});

t('схоже на щомісячний платіж: «так» додає рядок на «Регулярні», «ні»: більше ніколи; категорії з бюджетом і «усі платежі категорії» не пропонуються', () => {
  const ops = []; ['2026-12-14', '2027-01-15', '2027-02-14'].forEach(k => { ops.push([k, 149, 'Навчання', 'LINGVO TEST', FACT, -149, 8299]); ops.push([k, 233, 'Продукти', 'VODA TEST', FACT, -233, 5411]); ops.push([k, 610, 'Комуналка', 'GAZ TEST', FACT, -610, 4900]); });
  const go = () => { const env = setup({ rows: ops, start: '2026-12-01', at: '2027-03-12' }); env.ss.getSheetByName('Регулярні').getRange('N8').setValue(K(env.ctx, 'REG_ANY')); kit.freeze(env, at('2027-03-12', '18:05')); env.ctx.mbsTick(); return env; };
  let env = go(); eq(texts(env), ['«LINGVO TEST» / 149 ₴ · 14-го: щомісяця?']);
  answer(env, 0, 'так, щомісяця'); const reg = env.ss.getSheetByName('Регулярні').getRange('A5:I14').getValues().find(r => r[0] === 'LINGVO TEST'); eq(reg.slice(1, 5).concat(reg[8]), ['Навчання', 149, 14, 'щомісяця', 'так']); eq(texts(env), ['✓ «LINGVO TEST» / тепер на «💳 Платежі»']);
  env = go(); answer(env, 0, 'ні, не треба'); eq([texts(env), JSON.parse(env.docProps.getProperty('five_no'))], [['✓ «LINGVO TEST» / більше не питаю'], ['LINGVO TEST']]); eq(env.ctx.fiveSuggest_(env.ss, env.ctx.readJournal_(env.ss), '2027-03-12'), []);
});

t('до п\'яти на тиждень: решта почекає, і таблиця так і каже; 10 хв після вашої відповіді список не рухається; відповіли на п\'ять: «Це все» стає сама; зняли галочку: ще п\'ять; новий тиждень рахує заново', () => {
  const rows = Array.from({ length: 11 }, (x, i) => ['2027-03-0' + (1 + i % 9), 900 - i * 30, '', 'SHOP ' + 'ABCDEFGHIJK'[i] + 'TEST', DRAFT, -(900 - i * 30), 5999]), env = setup({ rows: rows });
  eq([texts(env).length, texts(env)[0], more(env)], [5, 'SHOP ATEST / 01.03 · 900 ₴', 'Відповідь у жовтій клітинці, решту зробить таблиця. Ще 6 почекає до наступного тижня.']);
  answer(env, 0, 'Техніка'); env.ctx.goalSync_(env.ss); eq(texts(env)[0], '✓ SHOP ATEST / Техніка', 'новий імпорт списку під пальцем не зрушив');
  kit.freeze(env, at('2027-03-10', '10:11')); env.ctx.goalSync_(env.ss); eq([texts(env).length, texts(env)[0], texts(env)[3], more(env)], [4, 'SHOP BTEST / 02.03 · 870 ₴', 'SHOP ETEST / 05.03 · 780 ₴', 'Відповідь у жовтій клітинці, решту зробить таблиця. Ще 6 почекає до наступного тижня.'], 'одна відповідь уже є: лишилось чотири');
  for (let i = 0; i < 4; i++) answer(env, i, 'Техніка');
  eq([texts(env).length, texts(env)[3], more(env), five(env).done, five(env).ans, G(env).getRange(GL(env).all, 1).getValue()], [4, '✓ SHOP ETEST / Техніка', '✓ Розібрано 10.03. Наступне: 12.03. Ще 6 почекає. Хочете зараз: зніміть галочку.', '2027-03-10', 5, true]);
  kit.freeze(env, at('2027-03-10', '10:25')); env.ctx.goalSync_(env.ss); eq([texts(env), env.docProps.getProperty('five_left')], [[], '0']);
  edit(env, GL(env).all, 1, false); eq([texts(env).length, texts(env)[0], more(env)], [5, 'SHOP FTEST / 06.03 · 750 ₴', 'Відповідь у жовтій клітинці, решту зробить таблиця. Ще 1 почекає до наступного тижня.']);
  edit(env, GL(env).all, 1, true); eq([texts(env), more(env)], [[], '✓ Розібрано 10.03. Наступне: 12.03. Ще 6 почекає. Хочете зараз: зніміть галочку.']);
  edit(env, GL(env).all, 1, false); answer(env, 0, 'Техніка'); kit.freeze(env, at('2027-03-12', '18:05')); env.ctx.fiveIfDue_(env.ss); eq([five(env).ans, texts(env).length, five(env).done], [undefined, 5, '']);
});

/* ---------- місії ---------- */

t('місії за станом: у мінусі борг, підписка, діра; у плюсі спершу відкласти вільне; біля кожної, що станеться з датою; перша п\'ятниця місяця: одна про дохід', () => {
  const regs = PAY.concat(SUBS, [debt('Каса', 1100, 20, '2026-12-20', 'кредит', 6600, 130)]);
  const minus = setup({ reg: regs.concat([food(40300)]), rows: EATS }), m = mis(minus);
  eq(m.map(x => x[0]), ['1. Закрити «Каса» достроково: 6 600 ₴. Це ваш найдорожчий борг: 130 ₴ комісії щомісяця.', '2. Вимкнути «Хмара тест»: 340 ₴ на місяць, 4 080 ₴ на рік. Скасуйте в застосунку, тоді на «💳 Платежі» впишіть 0.', '3. Відмовтесь від роботи, яка майже нічого не дає.'],
    'тиждень почався 05.03, перша п\'ятниця: третя про дохід');
  eq(m[1][1], 'До плюсу бракуватиме 990 ₴ замість 1 330 ₴.'); eq(chosen(minus), 'Поставте одну галочку.');
  const plus = setup({ reg: regs.concat([food(22200)]), rows: EATS, at: '2027-03-17', main: { 'Фокус-період: на кінець за планом': 2370 } }), p = mis(plus);
  eq(p.map(x => x[0]), ['1. Відкласти на ціль 2 300 ₴: це вільне до кінця місяця після всіх планів і бюджетів.', '2. Вимкнути «Хмара тест»: 340 ₴ на місяць, 4 080 ₴ на рік. Скасуйте в застосунку, тоді на «💳 Платежі» впишіть 0.', '3. Тиждень без «Доставка їжі»: зазвичай це 490 ₴ на тиждень.']);
  assert.ok(/^Ціль ближче на \d+ (день|дні|днів): \d\d\.\d\d\.2027 → \d\d\.\d\d\.2027\.$/.test(p[1][1]) && /^Якщо так щотижня: ціль ближче на /.test(p[2][1]), JSON.stringify(p));
  eq(setup({ reg: [], goal: false }).ctx.fiveGet_().mis, undefined, 'порожня таблиця: місій немає');
});

t('чисті місії: у нулі спершу підписка й діра; обране не повторюється, показане йде останнім, минула підряд ні; один платіж на після зарплати: робить скрипт', () => {
  const c = makeEnv({}).ctx, L = (name, kind, per, o) => Object.assign({ name: name, kind: kind, per: per }, o);
  const f = free => ({ today: '2027-03-19', start: 0, tax: 0, life: { per: 50000 - 340 - free }, lines: [L('дохід', 'in', 50000), L('Хмара', 'must', 340, { cat: 'Підписки' })] });
  const a = (free, o) => { const ff = f(free), base = c.goalRun_(ff, 60000, null); return Object.assign({ f: ff, rest: 60000, s: { sum: 60000, months: base.months, parts: { in: 50000 } }, rows: [{ p: '☕ Кава', key: '2027-03-10', e: FACT, o: 640 }], today: '2027-03-19', own: 0, payday: '', moves: null, subs: [ff.lines[1]], seen: {}, skip: '', earn: false }, o); };
  const ids = (free, o) => c.fiveMissions_(a(free, o)).map(x => x.id);
  eq([ids(1000), ids(9000, { own: 640 }), ids(-500)], [['sub:Хмара', 'hole:Кава', 'earn3'], ['goal', 'sub:Хмара', 'hole:Кава'], ['sub:Хмара', 'hole:Кава', 'earn3']]);
  const two = a(1000, { rows: [] }); two.subs = two.subs.concat([L('Кіно', 'must', 290, { cat: 'Підписки' })]); eq(c.fiveMissions_(two).map(x => x.id), ['sub:Хмара', 'earn3', 'sub:Кіно'], 'менше трьох: друга підписка');
  eq([ids(1000, { seen: { 'sub:Хмара': '2027-04-01' } }), ids(1000, { seen: { 'sub:Хмара': '2027-03-19' } })[0], ids(1000, { skip: 'hole:Кава' }), ids(1000, { seen: { 'sub:Хмара': '~2027-04-01' } })], [['hole:Кава', 'earn3'], 'sub:Хмара', ['sub:Хмара', 'earn3'], ['hole:Кава', 'earn3', 'sub:Хмара']], 'обране три тижні не повертається, показане й не обране: останнім');
  const mv = { periods: [{ key: '2027-03-05', to: '2027-03-22', need: 540, sum: 680, items: [{ key: '2027-03-20', b: 680, c: 'Краса', d: 'стрижка' }] }] }, x = c.fiveMissions_(a(-500, { moves: mv }))[0];
  eq([x.id, sp(x.short), sp(x.eff), x.act.to], ['move', 'Перенести «стрижка» (680 ₴) на 22.03', 'До зарплати не бракуватиме 540 ₴. Дата цілі та сама', '2027-03-22']);
  eq([1, 2, 3, 4, 5, 6].map(m => c.fiveMissions_(Object.assign(a(-500), { today: '2027-0' + m + '-19', earn: true })).pop().id), ['earn1', 'earn2', 'earn3', 'earn1', 'earn2', 'earn3'], 'щомісяця інша з трьох');
});

t('галочка: місію обрано, рішення в «Щоденнику», решта галочок знята; передумали: інша; зняли: жодної', () => {
  const env = setup({ at: '2027-03-17' }); eq(mis(env).map(x => x[2]), [false, false, false]);
  pick(env, 0); eq([mis(env).map(x => x[2]), chosen(env), decisions(env)], [[true, false, false], '✓ Місія тижня: Вимкнути «Хмара тест»: 340 ₴ на місяць. Підсумок 19.03.', ['Вимкнути «Хмара тест»: 340 ₴ на місяць']]);
  pick(env, 1); eq([mis(env).map(x => x[2]), five(env).pick.i, decisions(env)[0].split('; ').length], [[false, true, false], 1, 2]);
  pick(env, 1, false); eq([mis(env).map(x => x[2]), five(env).pick], [[false, false, false], null]);
});

t('перенести платіж: дата в журналі міняється одразу, зняли галочку: стара дата повертається', () => {
  const env = setup({ at: '2027-03-17', rows: [['2027-03-20', 680, 'Краса', 'стрижка', 'план']] }), c = env.ctx, x = five(env);
  x.mis = [{ id: 'move', short: 'Перенести «стрижка» (680 ₴) на 22.03', text: 'т', eff: 'е', act: { move: [{ k: c.fiveRowKey_(c.readJournal_(env.ss)[0]), from: '2027-03-20' }], to: '2027-03-22' } }]; env.docProps.setProperty('five', JSON.stringify(x));
  pick(env, 0); eq(row(env, 'стрижка').d, '2027-03-22'); assert.ok(env.docProps.getProperty('lastEdit'));
  pick(env, 0, false); eq(row(env, 'стрижка').d, '2027-03-20');
});

/* ---------- п'ятниця ---------- */

t('п\'ятниця 18:00: нові місії, підсумок минулої й одне тихе повідомлення з посиланням на вкладку; удруге цього тижня нічого', () => {
  const env = setup({ at: '2027-03-10', bot: true, rows: OPS.concat(EATS) }), c = env.ctx; env.tg.length = 0;
  const hole = mis(env).findIndex(x => /Тиждень без/.test(x[0])); pick(env, hole); eq(env.tg, [], 'вибір у таблиці повідомлень не шле');
  kit.freeze(env, at('2027-03-12', '17:50')); c.mbsTick(); eq(env.tg, []);
  kit.freeze(env, at('2027-03-12', '18:05')); c.mbsTick();
  eq([env.tg.length, env.tg[0].m, env.tg[0].loud], [1, 'sendMessage', false]);
  const x = env.tg[0].text;
  assert.ok(/^⏱ <b>П'ять хвилин\?<\/b>\n🎯 Море: [а-яії]+ 2027/.test(x) && /\nМинула місія: Тиждень без «Доставка їжі»\. 0 ₴ замість 490 ₴ 👏\n/.test(x) && /\nНового: 4, по дотику на кожне\.\nОдна місія на тиждень:\n1\. /.test(x), x);
  assert.ok(/<a href="https:\/\/docs\.google\.com\/spreadsheets\/d\/SS1\/edit#gid=\d+">відкрийте «Мої цілі»<\/a>$/.test(x) && x.indexOf('—') < 0, x);
  eq([five(env).wk, five(env).pick, chosen(env)], ['2027-03-12', null, 'Минула місія: Тиждень без «Доставка їжі». 0 ₴ замість 490 ₴ 👏']); assert.ok(!mis(env).some(m => /Доставка їжі/.test(m[0])), 'та сама місія підряд не повторюється');
  c.mbsTick(); kit.freeze(env, at('2027-03-15')); c.mbsTick(); eq(env.tg.length, 1);
});

t('без нагадування, «Тиша», без цілі чи пропущена п\'ятниця (понад чотири години: вночі не пишемо): місії нові, повідомлення немає; інший день вибирається в клітинці', () => {
  const go = (o, prep, when) => { const env = setup(Object.assign({ bot: true }, o)); if (prep) prep(env); env.tg.length = 0; kit.freeze(env, at((when || '2027-03-12 18:05').slice(0, 10), (when || '2027-03-12 18:05').slice(11))); env.ctx.mbsTick(); return [five(env).wk, env.tg.length]; };
  eq(go({}), ['2027-03-12', 1]); eq(go({}, env => edit(env, GL(env).five, 2, 'без нагадування')), ['2027-03-12', 0]); eq(go({}, env => env.ntMode('Тиша')), ['2027-03-12', 0]);
  eq(go({ goal: false }), ['2027-03-12', 0]); eq(go({}, null, '2027-03-14 09:00'), ['2027-03-12', 0]);
  eq([go({}, null, '2027-03-12 21:40'), go({}, null, '2027-03-13 00:20')], [['2027-03-12', 1], ['2027-03-12', 0]]);
  eq(go({}, env => edit(env, GL(env).five, 2, 'нд о 19:00')), ['2027-03-07', 0]); eq(go({}, env => edit(env, GL(env).five, 2, 'нд о 19:00'), '2027-03-14 19:02'), ['2027-03-14', 1]);
  const off = setup({ bot: true }); off.ctx.modSet_(off.ss, 'goal', false); off.tg.length = 0; kit.freeze(off, at('2027-03-12', '18:05')); eq(off.ctx.fiveIfDue_(off.ss), null);
});

t('відповідь боту цифрою: раз на запуск читаємо лише свій чат і лише після повідомлення; обрано: коротке «Записав»; далі не питаємо; за дві доби теж', () => {
  const env = setup({ bot: true, at: '2027-03-17' }), c = env.ctx, msg = (id, text, chat, when) => ({ update_id: id, message: { text: text, date: at(when || '2027-03-19', '18:30') / 1000, chat: { id: chat || 77, type: 'private' } } });
  kit.freeze(env, at('2027-03-19', '18:01')); c.mbsTick(); eq([env.tg.length, env.polls.length], [1, 0]);
  env.updates = [msg(5, '2', 99), msg(6, '1', 77, '2027-03-18'), msg(7, 'що це?')]; kit.freeze(env, at('2027-03-19', '18:16')); c.mbsTick(); eq([five(env).pick, five(env).wait.u, env.tg.length], [null, 8, 1]);
  env.updates.push(msg(8, '9')); c.mbsTick(); eq(env.tg[1].text, 'Є місії від 1 до 3.');
  env.updates.push(msg(9, ' 2. ')); c.mbsTick(); eq([five(env).pick.i, sp(env.tg[2].text), env.tg[2].loud, decisions(env).length], [1, '✓ Записав: ' + sp(five(env).mis[1].short), false, 1]); eq(mis(env).map(x => x[2]), [false, true, false]);
  const k = env.polls.length; c.mbsTick(); eq(env.polls.length, k, 'місію обрано: бота більше не питаємо');
  const late = setup({ bot: true, at: '2027-03-17' }); kit.freeze(late, at('2027-03-19', '18:01')); late.ctx.mbsTick(); kit.freeze(late, at('2027-03-21', '18:30')); late.ctx.mbsTick(); eq([late.polls.length, five(late).wait], [0, undefined]);
});

t('перемога тихо й одразу: закрито борг, чверть і половина цілі, з\'явився плюс; те саме двічі ні; видалений рядок не перемога', () => {
  const regs = PAY.concat([debt('Каса', 1100, 20, '2026-12-20', 'кредит', 6600, 0), food(39300)]), env = setup({ bot: true, reg: regs }), c = env.ctx, reg = env.ss.getSheetByName('Регулярні'); env.tg.length = 0;
  eq(state(env).kind, 'plus'); reg.getRange('P9').setValue(D(env, '2027-03-10')); c.goalSync_(env.ss);
  eq(env.tg.map(x => [x.loud, x.text]), [[false, '🏆 «Каса» закрито. 1 100 ₴ на місяць тепер ваші. Ціль ближче на 18 місяців.\n🌱 З\'явився плюс: щомісяця лишається 300 ₴.']]);
  c.goalSync_(env.ss); eq(env.tg.length, 1); goal(env, { have: 27000 }); eq(env.tg[1].text, '🎯 Море: перша чверть. Є 27 000 ₴ з 90 000 ₴.'); goal(env, { have: 21000 }); goal(env, { have: 24000 }); eq(env.tg.length, 2, 'вдруге про ту саму чверть ні');
  goal(env, { have: 90000 }); eq(env.tg[2].text, '🎉 Море: зібрано!');
  const del = setup({ bot: true, reg: regs }); del.tg.length = 0; rules(del, PAY.concat([food(39300)])); del.ctx.goalSync_(del.ss); assert.ok(!del.tg.some(x => /закрито/.test(x.text)));
  const mute = setup({ bot: true, reg: regs }); mute.ntMode('Тиша'); mute.tg.length = 0; mute.ss.getSheetByName('Регулярні').getRange('P9').setValue(D(mute, '2027-03-10')); mute.ctx.goalSync_(mute.ss); eq(mute.tg, []);
});

/* ---------- журнал, крок, перенесення ---------- */

t('«Журнал» (П-1): обрали чернетці категорію, одразу «✅ факт»; кілька рядків разом теж; переказ «уточніть», «⏳», ваш рядок без банку й B35 «ні»: без змін', () => {
  const env = setup({ rows: OPS.concat([['2027-03-01', 77, '', 'мій рядок', DRAFT]]), goal: false }), c = env.ctx, j = J(env), put = (a1, v) => { j.getRange(a1).setValue(v); c.onEdit({ range: j.getRange(a1) }); };
  put('C5', 'Продукти'); eq(j.getRange('E5').getValue(), FACT); put('C7', '↔ Переказ (уточніть)'); eq(j.getRange('E7').getValue(), DRAFT); put('C9', 'Техніка'); eq(j.getRange('E9').getValue(), DRAFT, '⏳'); put('C11', 'Техніка'); eq(j.getRange('E11').getValue(), DRAFT, 'не з банку');
  j.getRange('C6').setValue('Продукти'); j.getRange('C7').setValue('Подарунки'); c.onEdit({ range: j.getRange('C6:C8') }); eq(j.getRange('E6:E8').getValues().map(x => x[0]), [FACT, FACT, DRAFT], 'третій ще без категорії');
  env.ss.getSheetByName('Налаштування').getRange('B35').setValue('ні'); put('C8', 'Подарунки'); eq(j.getRange('E8').getValue(), DRAFT);
});

/** Аркуш цілі з будовою 0.7.0: ті самі підписи, рядки 9…15. */
function layout70(env) {
  const sh = G(env); sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).clearDataValidations(); sh.clear(); sh.hiddenRows = [];
  sh.getRange('A8:E8').setValues([['Куди йду', 'Головна ціль', 'Друга', 'Третя', 'Четверта']]);
  sh.getRange('A9:B15').setValues([['Що', 'Море'], ['Скільки', 90000], ['Валюта', '₴'], ['До коли', D(env, '2028-08-31')], ['Навіщо', 'щоб відпочити'], ['Банка', ''], ['Уже є', 4300]]); sh.getRange('A17').setValue('Як рахуємо');
  ['five', 'five_left', 'goal_vis'].forEach(k => env.docProps.deleteProperty(k));
}

t('крок 60 на таблиці з 0.7.0: блок під датою, ціль на місці, крок 59 не повторюється; вдруге нічого; «📦 Перенести дані» зі старої будови теж', () => {
  const env = setup(), c = env.ctx; layout70(env); env.docProps.setProperties({ schema_v: '59', prot: 'on' });
  const r = c.schemaRun_(env.ss); eq([r.rep.err, r.rep.steps.filter(x => x.lines[0] !== 'уже було').map(x => x.v)], ['', [60]]); const L = GL(env), v = k => G(env).getRange(L[k], 2).getValue();
  eq([v('name'), v('sum'), v('cur'), env.Utilities.formatDate(v('by'), TZ, 'yyyy-MM-dd'), v('why'), v('have')], ['Море', 90000, '₴', '2028-08-31', 'щоб відпочити', 4300]); eq([G(env).getRange(L.five, 1, 1, 2).getValues()[0], G(env).getRange('A17').getValue() !== 'Як рахуємо'], [['⏱ П\'ять хвилин', 'пт о 18:00'], true]);
  assert.ok(/місій на вибір 3/.test(r.rep.steps[0].lines[0]) && mis(env)[0][0], r.rep.steps[0].lines[0]); assert.ok(G(env).prots.some(p => p.unprot && p.unprot.indexOf('B' + L.q + ':B' + (L.q + K(c, 'FV_N') - 1)) >= 0), 'відповіді не під захистом'); assert.strictEqual(c.schemaRun_(env.ss).ran, false);
  const old = setup(), dst = setup({ goal: false }); layout70(old); dst.ctx.migrateCore_(old.ss, dst.ss); eq(['name', 'sum', 'have'].map(k => G(dst).getRange(L[k], 2).getValue()), ['Море', 90000, 4300]);
});

console.log(n + ' tests passed');
