// Блок 5.3 (0.5.21): ранковий прогноз (розрив за планом, «як зараз»), «можна на день» з планами, шапка за календарний місяць,
// лічильники (з ліміту без причини, чернетки від старту), норма бюджету до кінця тижня, тексти Telegram, «Перевірка». Дані вигадані.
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
const D = k => new Date(Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10), 10));
const today = env => env.Utilities.formatDate(new Date(), 'Europe/Kiev', 'yyyy-MM-dd');

/** «Пораховані» значення «Головного» (мок формул не рахує): підпис → значення. */
function mainValues(env, vals) {
  const sh = env.ss.getSheetByName('Головне');
  for (let r = 4; r < 120; r++) {
    const l = sh.getRange(r, 1).getValue();
    if (l in vals) sh.put(r, 2, vals[l], sh.cell(r, 2).f);
  }
}
/** «Дні» значеннями: з сьогодні, [день від сьогодні, «як зараз» (M)]; між точками значення попередньої; ліміт G. */
function daysValues(env, pts, lim) {
  const c = env.ctx, sh = env.ss.getSheetByName('Дні'), t0 = today(env);
  for (let i = 0; i < 60; i++) {
    const p = pts.filter(x => x[0] <= i).pop();
    sh.put(6 + i, 1, D(c.addDays_(t0, i)), sh.cell(6 + i, 1).f);
    sh.put(6 + i, 7, lim, sh.cell(6 + i, 7).f);
    sh.put(6 + i, 13, p[1], sh.cell(6 + i, 13).f);
  }
}
/** Рядок журналу: A…H і службові колонки (мок їх не рахує). */
function put(env, r, vals, svc) {
  const j = env.ss.getSheetByName('Журнал');
  j.getRange(r, 1, 1, 8).setValues([vals]);
  Object.keys(svc || {}).forEach(col => j.put(r, env.colNum(col), svc[col], j.cell(r, env.colNum(col)).f));
}
const mainF = (env, label) => {
  const sh = env.ss.getSheetByName('Головне'), v = sh.getRange('A1:A120').getValues(), i = v.findIndex(r => r[0] === label);
  assert.ok(i >= 0, 'немає «' + label + '»');
  return { f: sh.getRange(i + 1, 2).getFormula(), row: i + 1 };
};

t('B-33: ранковий прогноз: розрив за планом як у шапці (з, до, бракує, що закриє); «як зараз»: перший день за лімітом, а не найнижча точка; порада для першого розриву', () => {
  const env = setup(), c = env.ctx, t0 = today(env), k = d => c.addDays_(t0, d), dd = d => c.dd_(k(d));
  mainValues(env, { 'Сьогодні': D(t0), 'Доступно моїх сьогодні': 6000, 'Кредитний ліміт': 60000, 'Межа «близько до ліміту»': 5000,
    'Розрив за планом: з': D(k(8)), 'Розрив за планом: до': D(k(12)), 'Розрив за планом: бракує до': 6300, 'Розрив за планом: закриє надходження': D(k(13)),
    'Найнижча точка «як зараз»': -75000, 'Дата найнижчої «як зараз»': D(k(43)) });
  // «як зараз» з лімітом: 9 000, з 5-го дня 3 000 (менше межі), з 8-го −4 000 (за лімітом), 12-го −9 000, 13-го зарплата +8 000; 43-го −15 000 (найнижча)
  daysValues(env, [[0, -51000], [5, -57000], [8, -64000], [12, -69000], [13, -52000], [40, -66000], [43, -75000], [44, -50000]], 60000);
  put(env, 5, [D(k(9)), 6500, 'Техніка', 'ноутбук', 'план', '', '', ''], { I: 'Витрати', M: 1, AI: -6500 });
  put(env, 6, [D(k(13)), 24000, 'Зарплата', '', 'план', '', '', ''], { I: 'Надходження', M: 1, R: 'надходження', AI: 24000 });
  put(env, 7, [D(k(40)), 3000, 'Подорожі', 'квитки', 'план', '', '', ''], { I: 'Витрати', M: 1, AI: -3000 });
  const r = c.buildMorning_(env.ss, {}), a = r.alerts.join('\n');
  assert.ok(r.alerts.indexOf('⛔ <b>Розрив за планом</b> ' + dd(8) + '–' + dd(12) + ': бракує навіть з лімітом до <b>6 300 ₴</b> · закриє надходження ' + dd(13) + '.') >= 0, a);
  assert.ok(r.alerts.indexOf('📉 <b>Якщо тратити як зараз</b>: за лімітом з <b>' + dd(8) + '</b> до ' + dd(12) + ' (бракує до 9 000 ₴); найглибше ' + dd(43) + ': 15 000 ₴.') >= 0, a);
  assert.ok(!/📉 <b>Прогноз<\/b>/.test(a) && a.indexOf(dd(43) + ' вийде за ліміт') < 0, 'найнижча точка не замість першого дня');
  const tip = r.alerts.find(x => /^💡/.test(x));
  assert.ok(tip && tip.indexOf('перенесіть на після ' + dd(13) + ' (надходження 24 000 ₴): ' + dd(9) + ' «Техніка» 6 500 ₴.') > 0, tip);
  assert.ok(tip.indexOf('Подорожі') < 0, 'порада для першого розриву, не для найнижчої точки');
  // радник Gemini: той самий перший розрив і ті самі плани, які можна переносити
  const adv = d => K(c, 'advDate_')(k(d)), flex = c.planFlexFn_(c.regList_(env.ss), c.regDict_(env.ss).dict);
  const snap = c.gapSnapshot_(c.readJournal_(env.ss).filter(o => !o.blank && o.key), t0, c.mainByLabel_(env.ss), true, 'Europe/Kiev', flex).join('\n');
  assert.ok(snap.indexOf('- Перший розрив за планом ' + adv(8) + '–' + adv(12) + ': бракує навіть з лімітом до 6 300 грн, закриє надходження ' + adv(13) + '.') >= 0, snap);
  assert.ok(/на після .* \(надходження 24 000 грн\): .*«Техніка» 6 500 грн\./.test(snap) && snap.indexOf('Подорожі') < 0, snap);
  // розриву за планом немає, «як зараз» лише нижче межі: один рядок про межу, порада для нього
  mainValues(env, { 'Розрив за планом: з': '', 'Розрив за планом: до': '', 'Розрив за планом: бракує до': '', 'Розрив за планом: закриє надходження': '' });
  daysValues(env, [[0, -51000], [6, -58000], [9, -59000], [13, -40000]], 60000);
  const r2 = c.buildMorning_(env.ss, {}), a2 = r2.alerts.join('\n');
  assert.ok(!/Розрив за планом/.test(a2), a2);
  assert.ok(r2.alerts.indexOf('📉 <b>Якщо тратити як зараз</b>: з <b>' + dd(6) + '</b> на картці з лімітом лишиться менше межі 5 000 ₴ (найменше ' + dd(9) + ': 1 000 ₴).') >= 0, a2);
  assert.ok(/перенесіть на після .*«Техніка» 6 500 ₴/.test(a2), a2);
  // усе гаразд: ні розриву, ні межі, ні поради
  daysValues(env, [[0, -40000]], 60000);
  const a3 = c.buildMorning_(env.ss, {}).alerts.join('\n');
  assert.ok(!/як зараз|Розрив|💡/.test(a3), a3);
  // чиста функція: перший відрізок і найнижча точка у вікні
  const g = c.nowGap_([{ key: '2027-03-01', now: -10, lim: 100 }, { key: '2027-03-02', now: -120, lim: 100 }, { key: '2027-03-03', now: -130, lim: 100 },
    { key: '2027-03-04', now: 50, lim: 100 }, { key: '2027-03-05', now: -150, lim: 100 }], '2027-03-01', 30);
  assert.strictEqual(JSON.stringify(g), JSON.stringify({ from: '2027-03-02', to: '2027-03-03', low: -30, lowKey: '2027-03-03', over: true, min: -50, minKey: '2027-03-05' }));
  assert.strictEqual(c.nowGap_([{ key: '2027-03-01', now: 0, lim: 100 }], '2027-03-01', 30), null);
});

t('B-14: «Можна на день» з планами періоду (0, коли плани більші за «мої»); у Telegram і на «Charts» та сама цифра', () => {
  const env = setup(), c = env.ctx, t0 = today(env), k = d => c.addDays_(t0, d);
  const per = mainF(env, 'Можна на день'), mine = mainF(env, 'Доступно моїх сьогодні'), tot = mainF(env, 'Період «моїх»: на кінець за планом'), days = mainF(env, 'Днів до кінця періоду');
  assert.strictEqual(per.f, '=IF(N(B' + mine.row + ')>0,MAX(0,MIN(B' + mine.row + ',N(B' + tot.row + ')))/MAX(1,B' + days.row + '),0)');
  const ch = env.ss.getSheetByName('Дані графіків'), keys = K(c, 'CH_KEYS'), f = name => ch.getRange(keys.indexOf(name) + 2, 2).getFormula();
  assert.ok(/MATCH\("Можна на день",'Головне'!\$A\$1:\$A\$150,0\)/.test(f('perDay')), f('perDay'));
  mainValues(env, { 'Сьогодні': D(t0), 'Доступно моїх сьогодні': 8000, 'Можна на день': 0, 'Днів до кінця періоду': 10, 'Період «моїх»: до': D(k(9)),
    'Фокус-період: до': D(k(9)), 'Фокус-період: на кінець за планом': -2300, 'Фокус-період: вільно на день': 0 });
  const r = c.buildMorning_(env.ss, {});
  assert.ok(r.text.indexOf('💚 Доступно «моїх»: <b>8 000 ₴</b> · з планами вільних на день немає (10 дн. до ' + c.dd_(k(9)) + ')') >= 0, r.text);
  assert.ok(r.text.indexOf('≈ <b>800 ₴</b>') < 0, 'не «мої» ÷ дні');
  mainValues(env, { 'Можна на день': 450, 'Фокус-період: на кінець за планом': 4500, 'Фокус-період: вільно на день': 450 });
  const r2 = c.buildMorning_(env.ss, {});
  assert.ok(r2.text.indexOf('💚 Доступно «моїх»: <b>8 000 ₴</b> · ≈ <b>450 ₴</b> на день з планами (10 дн. до ' + c.dd_(k(9)) + ')') >= 0, r2.text);
  assert.ok(r2.text.indexOf('на кінець за планом <b>4 500 ₴</b>\n') >= 0, 'той самий період: «на день» не вдруге');
});

t('B-13: шапка G1:H1 і плитка «мої до кінця місяця» за календарний місяць (за датою операції, не за бюджетним місяцем)', () => {
  const env = setup(), c = env.ctx;
  const key = mainF(env, 'Місяць «моїх»: ключ'), tot = mainF(env, 'Місяць «моїх»: на кінець за планом');
  assert.strictEqual(key.f, '=EOMONTH(TODAY(),-1)+1');
  const w = "'Журнал'!$A$5:$A$3004,\">=\"&B" + key.row + ",'Журнал'!$A$5:$A$3004,\"<=\"&EOMONTH(B" + key.row + ',0)';
  // версія 0.5.28 (B-38): плани без нижньої межі дати: з минулою датою з попередніх місяців вони теж «сьогодні»
  assert.strictEqual(tot.f, "=SUMIFS('Журнал'!$S$5:$S$3004," + w + ")-SUMIFS('Журнал'!$T$5:$T$3004," + w + ")+SUMIFS('Журнал'!$AI$5:$AI$3004,'Журнал'!$A$5:$A$3004,\"<=\"&EOMONTH(B" + key.row + ',0))');
  const ch = env.ss.getSheetByName('Дані графіків'), keys = K(c, 'CH_KEYS'), f = name => ch.getRange(keys.indexOf(name) + 2, 2).getFormula(), m0 = '$B$' + (keys.indexOf('m0') + 2);
  ['mineMonth', 'spentMine'].forEach(x => {
    assert.ok(f(x).indexOf("'Журнал'!$A$5:$A$3004,\">=\"&" + m0) > 0 && f(x).indexOf("'Журнал'!$Q$5:$Q$3004") < 0, x + ': ' + f(x));
  });
  // версія 0.5.28 (B-38): плани без нижньої межі дати (з минулою датою з попередніх місяців теж «сьогодні»): до кінця цього місяця
  assert.ok(f('planOut').indexOf('">="&') < 0 && f('planOut').indexOf("'Журнал'!$A$5:$A$3004,\"<\"&EDATE(" + m0 + ',1)') > 0 && f('planOut').indexOf("'Журнал'!$Q$5:$Q$3004") < 0, 'planOut: ' + f('planOut'));
  assert.ok(/SUMIFS\('Журнал'!\$AI\$5:\$AI\$3004,'Журнал'!\$R\$5:\$R\$3004,"надходження",'Журнал'!\$A\$5:\$A\$3004,"<"&EDATE\(/.test(f('mineMonth')), 'mineMonth: ' + f('mineMonth'));
  assert.ok(/SUMIFS\('Журнал'!\$AI\$5:\$AI\$3004,/.test(f('planOut')), 'план: як «мої» в шапці (AI)');
  assert.strictEqual(f('mineEnd'), '=' + '$B$' + (keys.indexOf('mineMonth') + 2) + '-$B$' + (keys.indexOf('spentMine') + 2) + '-$B$' + (keys.indexOf('planOut') + 2));
});

t('B-15, B-11: «з ліміту без причини»: лише факти цього місяця; чернетки: від старту обліку, у Telegram раз', () => {
  const env = setup(), c = env.ctx, t0 = today(env), k = d => c.addDays_(t0, d);
  const why = mainF(env, 'З ліміту без причини (рядків)'), dr = mainF(env, 'Чернеток чекають підтвердження');
  assert.ok(/^=COUNTIFS\('Журнал'!\$X\$5:\$X\$3004,"без причини",'Журнал'!\$W\$5:\$W\$3004,">0",'Журнал'!\$M\$5:\$M\$3004,0,'Журнал'!\$A\$5:\$A\$3004,">="&\(EOMONTH\(TODAY\(\),-1\)\+1\)/.test(why.f), why.f);
  assert.strictEqual(dr.f, "=IF(N('Налаштування'!$B$4)>0,COUNTIFS('Журнал'!$E$5:$E$3004,\"🏦 чернетка\",'Журнал'!$A$5:$A$3004,\">=\"&'Налаштування'!$B$4)," +
    "COUNTIF('Журнал'!$E$5:$E$3004,\"🏦 чернетка\"))");
  const start = k(-20);
  env.ss.getSheetByName('Налаштування').getRange('B4').setValue(D(start));
  const prevMonth = c.addDays_(t0.slice(0, 7) + '-01', -3);
  put(env, 5, [D(t0), 300, 'Продукти', '', '✅ факт', '', '', ''], { I: 'Витрати', M: 0, O: 300, W: 300, X: 'без причини' });
  put(env, 6, [D(prevMonth), 260, 'Розваги', '', '✅ факт', '', '', ''], { I: 'Витрати', M: 0, O: 260, W: 260, X: 'без причини' });
  put(env, 7, [D(k(-1)), 90, 'Кафе й ресторани', '', '🏦 чернетка', '', '', ''], { I: 'Витрати', M: 2, W: 90, X: 'без причини', Y: 'x1', AA: -90 });
  put(env, 8, [D(k(-10)), 40, 'Продукти', '', '🏦 чернетка', '', '', ''], { I: 'Витрати', M: 2, Y: 'x2', AA: -40 });
  put(env, 9, [D(k(-45)), 60, '', '', '🏦 чернетка', '', '', ''], { M: 2, Y: 'x3', AA: -60 });            // до старту обліку
  put(env, 10, [D(k(-90)), 70, '', '', '🏦 чернетка', '', '', ''], { M: 2, Y: 'x4', AA: -70 });
  const r = c.buildMorning_(env.ss, {}), a = r.alerts.join('\n');
  assert.ok(a.indexOf('❓ <b>З ліміту без причини: 1</b>: ' + c.dd_(t0) + ' Продукти 300 ₴.') >= 0, a);
  assert.ok(r.text.indexOf('🏦 Чернетки чекають підтвердження: <b>2</b> (з них старших за тиждень 1)') >= 0, r.text);
  assert.ok(!/Старіші чернетки/.test(r.text), 'вдруге внизу не пишемо');
});

t('B-32, B-24: «швидше норми» проти норми до кінця тижня (як тижневі плани бюджету); «Стан»: «▲ швидше норми (до дд.мм: N ₴)»', () => {
  const env = setup(), c = env.ctx;
  assert.strictEqual(JSON.stringify(c.budNorm_(12400, '2026-12-01')), JSON.stringify({ to: '2026-12-06', norm: 2400 }), 'вівторок 1-го: до неділі 6-го');
  assert.strictEqual(c.budNorm_(12400, '2026-12-06').to, '2026-12-06', 'неділя: сьогодні');
  assert.strictEqual(JSON.stringify(c.budNorm_(12400, '2026-12-30')), JSON.stringify({ to: '2026-12-31', norm: 12400 }), 'кінець місяця раніше за неділю');
  const rule = { cat: 'Продукти', amt: 12400, who: '' }, R = (key, v, e) => ({ key: key, c: 'Продукти', e: e || '✅ факт', m: e ? 2 : 0, o: v, b: v, bank: ['', '', -v] });
  const s1 = c.regBudgetText_(rule, [R('2026-12-01', 2300, '🏦 чернетка')], '2026-12-01');
  assert.ok(s1.indexOf('швидше норми') < 0 && /^💰 бюджет: лишилось 10 100 ₴ з 12 400 ₴ \(витрачено 2 300 ₴\)/.test(s1), s1);
  const s2 = c.regBudgetText_(rule, [R('2026-12-01', 2300), R('2026-12-02', 900)], '2026-12-02');
  assert.ok(s2.indexOf('(витрачено 3 200 ₴, ▲ швидше норми (до 06.12: 2 400 ₴))') > 0, s2);
  // Telegram: та сама норма; шапка: норма до неділі
  env.ss.getSheetByName('Довідник').getRange('F5').setValue(12400);
  const t0 = today(env), nw = c.budNorm_(12400, t0);
  const b = c.budgetLines_(env.ss, [{ key: t0, c: 'Продукти', e: '✅ факт', m: 0, o: 100, b: 100, bank: ['', '', ''] }], null);
  assert.ok(b[0].text.indexOf(' · норма до ' + c.dd_(nw.to) + ': ' + c.money0_(nw.norm) + ' ✓') > 0 && b[0].normTo === nw.to, b[0].text);
  const n5 = env.ss.getSheetByName('Довідник').getRange('N5').getFormula();
  assert.strictEqual(n5, '=IF($M5="","",N($F5)*DAY(MIN(TODAY()+7-WEEKDAY(TODAY(),2),EOMONTH(TODAY(),0)))/DAY(EOMONTH(TODAY(),0)))');
});

t('B-34: назва плану замість категорії; «старші за 2 дні» раз (тривога, не самоперевірка); тиждень: повернення не в топі, червоні чернетки видно; місяць: «борг зріс»', () => {
  const env = setup(), c = env.ctx, t0 = today(env), k = d => c.addDays_(t0, d);
  env.ss.getSheetByName('Налаштування').getRange('B4').setValue(D(k(-60)));
  put(env, 5, [D(t0), 300, 'Підписки', '[Регулярний] Хмарне сховище: ' + t0.slice(5, 7) + '.' + t0.slice(0, 4), '🔁 план регулярний', '', '', ''], { I: 'Витрати', M: 1 });
  put(env, 6, [D(k(-1)), 120, 'Підписки', '[Регулярний] Онлайн-курс: ' + t0.slice(5, 7) + '.' + t0.slice(0, 4), '🔁 план регулярний', '', '', ''], { I: 'Витрати', M: 1 });
  put(env, 7, [D(k(-4)), 50, 'Продукти', '', '🏦 чернетка', '', '', ''], { I: 'Витрати', M: 2, Y: 's1', AA: -50 });
  const ck = env.ss.getSheetByName('Перевірка'), lab = ck.getRange('A5:A30').getValues().map(x => x[0]), i = lab.indexOf(K(c, 'CHECK_STALE'));
  assert.ok(i >= 0, 'рядок «Перевірки» за підписом');
  ck.put(5 + i, 2, 1, ck.cell(5 + i, 2).f); ck.put(5 + i, 4, 'ПЕРЕВІРИТИ', ck.cell(5 + i, 4).f);
  const r = c.buildMorning_(env.ss, {});
  assert.ok(r.text.indexOf('🗓 Сьогодні/завтра за планом: ' + c.dd_(t0) + ' Хмарне сховище 300 ₴') >= 0, r.text);
  assert.ok(r.alerts.some(x => x.indexOf('Плани з минулою датою: 1</b> на 120 ₴ (рахуються сьогоднішнім днем): ' + c.dd_(k(-1)) + ' Онлайн-курс 120 ₴.') > 0), r.alerts.join('\n'));   // 0.5.28 (B-38)
  assert.ok(r.alerts.some(x => /Чернетки з банку старші за 2 дні: 1/.test(x)));
  assert.ok(!r.issues.some(x => /старші за 2 дні/.test(x)), r.issues.join('\n'));
  // тиждень: повернення окремо, червоні чернетки («↔ уточніть») теж «ще в чернетках»
  const w = c.weekOf_(t0), j = env.ss.getSheetByName('Журнал');
  j.getRange('A5:H7').setValues(Array(3).fill(Array(8).fill('')));
  put(env, 5, [D(w.from), 900, 'Продукти', '', '✅ факт', '', '', ''], { I: 'Витрати', M: 0, O: 900 });
  put(env, 6, [D(w.from), 400, 'Розваги', '', '✅ факт', '', '', ''], { I: 'Витрати', M: 0, O: 400 });
  put(env, 7, [D(w.to), -430, 'Дім і побут', '↩ повернення', '✅ факт', '', '', ''], { I: 'Витрати', M: 0, O: -430 });
  put(env, 8, [D(w.to), 640, '↔ Переказ (уточніть)', '', '🏦 чернетка', '', '', ''], { I: '↔ уточніть', M: 2, Y: 's2', AA: -640 });
  put(env, 9, [D(w.to), 660, '', '', '🏦 чернетка', '', '', ''], { M: 2, Y: 's3', AA: -660 });
  const wt = c.weeklyText_(env.ss, t0);
  assert.ok(wt.indexOf('Найбільше: Продукти 900 ₴; Розваги 400 ₴\n') > 0, wt);
  assert.ok(wt.indexOf('↩ Повернення: Дім і побут 430 ₴ (уже віднято)') > 0 && wt.indexOf('−430') < 0, wt);
  assert.ok(wt.indexOf('🏦 Ще в чернетках: 2 на 1 300 ₴ (не враховано вище)') > 0, wt);
  // місяць: «погашено мінус» → «борг зріс»
  const h = env.ss.getSheetByName('Історія місяців'), cols = K(c, 'H_COLS'), ym = c.prevYm_(t0.slice(0, 7)), row = cols.map(x => '');
  row[0] = ym; row[cols.indexOf('Погашено за бюджетний місяць (відкладено + невитрачене)')] = -7400; row[cols.indexOf('Борг за лімітом на кінець місяця')] = 21000;
  h.getRange(4, 1, 1, cols.length).setValues([row]);
  const mt = c.monthText_(env.ss, ym);
  assert.ok(mt.indexOf('🎯 Борг за бюджетний місяць зріс на 7 400 ₴ · борг на кінець 21 000 ₴') > 0 && !/Погашено за бюджетний місяць: −/.test(mt), mt);
  row[cols.indexOf('Погашено за бюджетний місяць (відкладено + невитрачене)')] = 3200;
  h.getRange(4, 1, 1, cols.length).setValues([row]);
  assert.ok(c.monthText_(env.ss, ym).indexOf('🎯 Погашено за бюджетний місяць: 3 200 ₴') > 0);
});

t('B-06: «Перевірка», «Рядки журналу без формул»: «Переказ між своїми рахунками» з порожнім «Типом» навмисно, не рахується', () => {
  const env = setup(), ck = env.ss.getSheetByName('Перевірка'), lab = ck.getRange('A5:A30').getValues().map(x => x[0]);
  const f = ck.getRange(5 + lab.indexOf('Рядки журналу без формул (є категорія, а «Тип» порожній)'), 2).getFormula();
  assert.strictEqual(f, "=COUNTIFS('Журнал'!$C$5:$C$3004,\"<>\",'Журнал'!$I$5:$I$3004,\"\")-COUNTIFS('Журнал'!$C$5:$C$3004,\"Переказ між своїми рахунками\",'Журнал'!$I$5:$I$3004,\"\")");
  const old = ck.getRange(5 + lab.indexOf('Чернетки, старші за тиждень (інфо)'), 2).getFormula();
  assert.ok(/'Журнал'!\$A\$5:\$A\$3004,">="&N\('Налаштування'!\$B\$4\)\)$/.test(old), 'старіші за тиждень: від старту обліку: ' + old);
});

t('крок 45 на старій таблиці: «Головне», шапка, «Дані графіків», «Перевірка» нинішніми формулами; ваші дані не змінюються; вдруге нічого', () => {
  const env = setup(), c = env.ctx, ss = env.ss, m = ss.getSheetByName('Головне'), ch = ss.getSheetByName('Дані графіків'), ck = ss.getSheetByName('Перевірка');
  const keys = K(c, 'CH_KEYS'), chRow = name => keys.indexOf(name) + 2;
  const want = { per: mainF(env, 'Можна на день').f, key: mainF(env, 'Місяць «моїх»: ключ').f, perDay: ch.getRange(chRow('perDay'), 2).getFormula(),
    planOut: ch.getRange(chRow('planOut'), 2).getFormula(), n5: ss.getSheetByName('Довідник').getRange('N5').getFormula() };
  const ckRow = 5 + ck.getRange('A5:A30').getValues().map(x => x[0]).indexOf('Рядки журналу без формул (є категорія, а «Тип» порожній)'), ckF = ck.getRange(ckRow, 2).getFormula();
  // як до версії 45
  m.getRange(mainF(env, 'Можна на день').row, 2).setFormula('=IF(N(B9)>0,B9/MAX(1,B70),0)');
  m.getRange(mainF(env, 'Місяць «моїх»: ключ').row, 2).setFormula('=IF(AND(MINIFS(1,1)>0),EDATE(DATE(YEAR(TODAY()),MONTH(TODAY()),1),1),DATE(YEAR(TODAY()),MONTH(TODAY()),1))');
  ch.getRange(chRow('perDay'), 2).setFormula('=IF($B$22>0,$B$22/$B$14,0)');
  ch.getRange(chRow('planOut'), 2).setFormula("=SUMIFS('Журнал'!$N$5:$N$3004,'Журнал'!$Q$5:$Q$3004,$B$3)");
  ck.getRange(ckRow, 2).setFormula("=COUNTIFS('Журнал'!$C$5:$C$3004,\"<>\",'Журнал'!$I$5:$I$3004,\"\")");
  ss.getSheetByName('Довідник').getRange('N5').setFormula('=IF($M5="","",N($F5)*DAY(TODAY())/DAY(EOMONTH(TODAY(),0)))');
  put(env, 5, [D(today(env)), 250, 'Продукти', 'хліб', '✅ факт', '', '', '']);
  env.docProps.setProperty('schema_v', '44');
  const step = K(c, 'STEPS').find(x => x.v === 45);
  assert.ok(step, 'крок 45 є');
  assert.strictEqual(step.done(ss), false);
  assert.strictEqual(c.schemaTick_(ss), true);
  assert.ok(Number(env.docProps.getProperty('schema_v')) >= 45);
  assert.strictEqual(step.done(ss), true);
  assert.strictEqual(mainF(env, 'Можна на день').f, want.per);
  assert.strictEqual(mainF(env, 'Місяць «моїх»: ключ').f, want.key);
  assert.strictEqual(ch.getRange(chRow('perDay'), 2).getFormula(), want.perDay);
  assert.strictEqual(ch.getRange(chRow('planOut'), 2).getFormula(), want.planOut);
  assert.strictEqual(ck.getRange(ckRow, 2).getFormula(), ckF);
  assert.strictEqual(ss.getSheetByName('Довідник').getRange('N5').getFormula(), want.n5);
  const mine = c.readJournal_(ss).filter(o => !o.blank);
  assert.strictEqual(JSON.stringify(mine.map(o => [o.key, o.b, o.c, o.d, o.e])), JSON.stringify([[today(env), 250, 'Продукти', 'хліб', '✅ факт']]), 'ваш рядок як був');
  const lines = JSON.parse(env.docProps.getProperty('schema_last')).steps.find(s => s.v === 45).lines.join('\n');
  assert.ok(/календарний/.test(lines) && /з планами/.test(lines) && /«Перевірка»/.test(lines), lines);
  assert.strictEqual(JSON.stringify(c.stepForecast45_(ss)), '[]', 'вдруге: нічого');
});

t('B-50 (0.6.0): Telegram після імпорту: чернетки від старту обліку, як у шапці журналу й зранку, а не всі за історію', () => {
  const env = setup(), c = env.ctx, t0 = today(env), k = d => c.addDays_(t0, d);
  env.ss.getSheetByName('Налаштування').getRange('B4').setValue(D(k(-10)));
  put(env, 5, [D(k(-2)), 210, 'Продукти', 'HOMEMAX', '🏦 чернетка', '', '', ''], { I: 'Витрати', M: 2 });
  put(env, 6, [D(k(-40)), 130, 'Таксі', 'давнє', '🏦 чернетка', '', '', ''], { I: 'Витрати', M: 2 });
  put(env, 7, [D(k(-55)), 90, '', 'давнє', '🏦 чернетка', '', '', ''], { M: 2 });
  const text = () => c.importText_(env.ss, Object.assign(c.emptyReport_(), { accounts: [] }), { at: '12:45', attempt: 0 });
  assert.ok(/Чернетки чекають «✅ факт»: <b>1<\/b>/.test(text()), text());
  assert.ok(/Чернетки чекають підтвердження: <b>1<\/b>/.test(c.buildMorning_(env.ss, {}).text), 'та сама цифра зранку');
  env.ss.getSheetByName('Журнал').getRange('E5').setValue('✅ факт');
  assert.ok(!/Чернетки чекають/.test(text()), 'від старту обліку чернеток немає: без рядка');
});

t('B-51 (0.6.0): «Вчора витрачено … з ліміту»: і чернетки (гроші вже пішли), як у журналі; «мої» вже закінчились: наступний мінус «у наступному періоді», а не «через 18 дн.»', () => {
  const env = setup(), c = env.ctx, t0 = today(env), k = d => c.addDays_(t0, d), ddk = d => c.dd_(k(d));
  mainValues(env, { 'Сьогодні': D(t0), 'Доступно моїх сьогодні': -1300, 'Кредитний ліміт': 60000 });
  put(env, 5, [D(k(-1)), 40, 'Кава та перекуси', '', '✅ факт', '', '', ''], { I: 'Витрати', M: 0, O: 40, W: 6 });
  put(env, 6, [D(k(-1)), 445, 'Продукти', 'HOMEMAX', '🏦 чернетка', '', '', ''], { I: 'Витрати', M: 2, W: 445, AA: -445 });
  put(env, 7, [D(k(-1)), 900, 'Одяг і взуття', '', 'план', '', '', ''], { I: 'Витрати', M: 1, W: 0 });
  put(env, 8, [D(k(12)), 24000, 'Зарплата', '', 'план', '', '', ''], { I: 'Надходження', M: 1, R: 'надходження', J: 24000, AI: 24000, AJ: D(k(12)) });
  put(env, 9, [D(k(18)), 26100, 'Техніка', 'ноутбук', 'план', '', '', ''], { I: 'Витрати', M: 1, J: -2100, AI: -26100, AJ: D(k(12)) });
  const r = c.buildMorning_(env.ss, {}), a = r.alerts.join('\n');
  assert.ok(/Вчора витрачено: <b>485 ₴<\/b> \(з них у чернетках 1 на 445 ₴, підтвердіть\), з ліміту 451 ₴/.test(r.text), r.text.split('\n')[1]);
  assert.ok(/▲▲ <b>«Мої» закінчились<\/b>: мінус 1 300 ₴/.test(a), a);
  const next = r.alerts.find(x => /^▲ </.test(x));
  assert.ok(next && next.indexOf('▲ <b>У наступному періоді «мої» за планом закінчаться</b> ' + ddk(18) + ' («Техніка» 26 100 ₴): до кінця планів з ліміту до 2 100 ₴.') === 0, next);
  mainValues(env, { 'Доступно моїх сьогодні': 700 });
  assert.ok(c.buildMorning_(env.ss, {}).alerts.some(x => x.indexOf('▲ <b>За планом «мої» закінчаться</b> через 18 дн., ' + ddk(18)) === 0), '«мої» ще є: як і раніше');
});

console.log(n + ' tests passed');
