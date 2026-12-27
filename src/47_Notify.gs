/** 47_Notify.gs: Аркуш «🔔 Сповіщення»: режим «Тиша · Картинка · Усе», година і рядок на кожне сповіщення. */

/*
 * Угорі три вибори (версія 0.6.0): режим (B2), година ранкового (B3), рядок зі звуком, коли горить (B4). «Картинка» (типово): вранці один графік
 * з вашою метою («🎯 Моя мета»; мети немає: «Гроші до зарплати»), тиждень і місяць теж картинками, без тексту й звуку. «Тиша»: нічого. «Усе»: тексти й графіки за таблицею нижче.
 * Таблицю видно лише в режимі «Усе»; ваші «так» / «ні» в ній не губляться. Що й як надсилає кожен режим: 51_Quiet.gs.
 * Таблиця: рядок на сповіщення: що, коли приходить, що в ньому і навіщо, «Надсилати» (так / ні), «Умова» (зі списку цього рядка),
 * «Останнє» (пише скрипт: надіслано чи пропущено й чому). Рядки «↳»: частини ранкового підсумку (вимкнули: цього блоку в підсумку немає).
 * Службова колонка G: id рядка (порядок і назви можуть мінятися між версіями, ваші «так» / «ні» й умови лишаються за id).
 * Колонка H «Графік» (версія 0.5.22, крок 50): «так» / «ні» там, де сповіщенню відповідає графік (pics: скільки картинок щонайбільше;
 * які саме: tgpKeys_ у 50_Pics.gs). Картинка йде окремим тихим повідомленням після тексту: tgPics_.
 * Рядка немає: надсилати завжди, крім імпорту: типово лише якщо є нові операції.
 * Ручні дії з меню («📨 Telegram зараз», підключення бота) надсилаються завжди; частини підсумку й тоді слухаються цього аркуша.
 */

const NT_MODE_CELL = 'B2', NT_HOUR_CELL = 'B3', NT_VOICE_CELL = 'B4', NT_STATE_ROW = 5;
const NT_HEAD = 6, NT_FIRST = 7, NT_W = 8, NT_ID_COL = 7, NT_PIC_COL = 8;
/** Режими: значення клітинки B2. Клітинки ще немає чи в ній щось інше: «Картинка». */
const NT_MODE = { quiet: 'Тиша', pic: 'Картинка', all: 'Усе' }, NT_MODES = [NT_MODE.pic, NT_MODE.quiet, NT_MODE.all];
const NT_MODE_WHAT = { [NT_MODE.pic]: 'щодня одна картинка: ваша мета й дата, коли дійдете (мети ще не вписано: «Гроші до зарплати»); раз на тиждень «П\'ять хвилин?»; тиждень і місяць теж картинками. Без звуку',
  [NT_MODE.quiet]: 'нічого не приходить: таблицю відкриваєте самі', [NT_MODE.all]: 'тексти й графіки; кожне сповіщення вмикається окремо, рядком на цьому аркуші' };
/** Година ранкового. У клітинці «о 7:00», а не «7:00»: інакше Таблиці зробили б з неї час. */
const NT_HOURS = [5, 6, 7, 8, 9, 10, 12, 17, 18, 19, 20, 21, 22];
function ntHour_(h) { return 'о ' + h + ':00'; }
const NT_VOICE_WHAT = 'єдине зі звуком, один рядок: за 7 днів забракне грошей на платіж, завтра строк податку ФОП чи внеску для грейсу. Банк мовчить другу добу: тихо, під картинкою';
const NT_ALWAYS = 'завжди', NT_ALERTS = 'лише якщо є тривоги', NT_YDAY = 'лише якщо вчора були операції', NT_NEW = 'лише якщо є нові операції',
  NT_FINAL = 'лише коли й повтори не вдались', NT_WEEK_OPS = 'лише якщо за тиждень були операції', NT_ERR = 'лише якщо помилка', NT_ISSUES = 'лише якщо є зауваження';
const NT_COLS = ['Сповіщення', 'Коли приходить', 'Що в ньому і навіщо', 'Надсилати', 'Умова', 'Останнє (пише скрипт)', 'id', 'Графік'];
/** Усі сповіщення Telegram. conds: умови (перша: типова); без conds: лише «так» / «ні». part: блок ранкового підсумку. pics: скільки графіків картинкою йде після тексту (колонка «Графік»). */
const NT = [
  { id: 'morning', name: '🌅 Ранковий підсумок', when: 'щодня о годині з клітинки ' + NT_HOUR_CELL + ' (не вдалось надіслати: ще раз за 20 хв)',
    what: 'учора витрачено, «мої» й скільки можна на день до зарплати, на картці на кінець місяця, «мої» на кінець періоду, чернетки; нижче тривоги й самоперевірка. ' +
      'Щоб зранку знати, скільки можна витрачати й що потребує уваги', conds: [NT_ALWAYS, NT_ALERTS, NT_YDAY], pics: 2 },
  { id: 'm.family', part: true, name: '↳ 👥 Сім\'я вчора', when: 'у ранковому, режим «сім\'я»', what: 'хто скільки витратив учора' },
  { id: 'm.mine', part: true, name: '↳ ▲ «Мої» в мінусі', when: 'у ранковому, тривога', what: '«мої» цього періоду (від зарплати) уже в мінусі, витрати з ліміту без причини' },
  { id: 'm.limitIn', part: true, name: '↳ ▲ Коли увійдете в ліміт', when: 'у ранковому, тривога (за планами на 31 день уперед)',
    what: 'з якого платежу й коли «мої» за планом підуть у мінус, скільки з ліміту до зарплати і що з гнучких планів перенести на неї' },
  { id: 'm.grace', part: true, name: '↳ 💳 Грейс Mono', when: 'у ранковому (модуль «💳 Кредитний ліміт»); за 5 днів до строку: тривога',
    what: 'скільки внести до строку, щоб не платити відсотки, і яка комісія, якщо перекривати переказами' },
  { id: 'm.soon', part: true, name: '↳ 🗓 Сьогодні й завтра за планом', when: 'у ранковому', what: 'плани на сьогодні й завтра: регулярні, борги, разові' },
  { id: 'm.budgets', part: true, name: '↳ 💰 Бюджети', when: 'у ранковому (модуль «💰 Бюджети категорій»), тривога', what: 'бюджет категорії перевищено або витрачаєте швидше норми' },
  { id: 'm.due', part: true, name: '↳ 🗓 План настав', when: 'у ранковому, тривога', what: 'минулі плани без факту: підтвердіть «✅ факт» чи перенесіть дату' },
  { id: 'm.bank', part: true, name: '↳ 🏦 Банк і чернетки', when: 'у ранковому, тривога', what: 'імпорт з банку не відпрацював, чернетки старші за 2 дні, червоні рядки без категорії' },
  { id: 'm.income', part: true, name: '↳ 💰 Прийшли надходження', when: 'у ранковому після зарплати (модуль «💳 Кредитний ліміт», є орієнтир погашення)',
    what: 'скільки відкласти на погашення ліміту цього місяця' },
  { id: 'm.forecast', part: true, name: '↳ 📉 Касовий розрив', when: 'у ранковому, тривога',
    what: 'розрив за планом, як у шапці журналу (з, до, скільки бракує, що закриє); «як зараз»: з якого дня за лімітом чи нижче межі «Налаштувань» B8; що перенести на після найближчого надходження' },
  { id: 'm.debts', part: true, name: '↳ 🤝 Борги й ліміти', when: 'у ранковому (модуль «🤝 Борги й розстрочки»)', what: 'залишки боргів, платіж боргу завтра й сьогодні, ліміт боргів понад чи близько' },
  { id: 'm.fop', part: true, name: '↳ 🧾 ФОП', when: 'у ранковому (модуль «🧾 ФОП»)', what: 'ліміт доходу групи (80, 90, 100 %) і податки за 5 днів, за день і в день строку' },
  { id: 'm.check', part: true, name: '↳ 🔧 Самоперевірка', when: 'у ранковому, наприкінці', what: 'чи працюють розклади, «Перевірка» й дані', conds: [NT_ALWAYS, NT_ISSUES] },
  { id: 'm.version', part: true, name: '↳ 🆕 Нова версія шаблону', when: 'у ранковому, раз на версію', what: 'вийшла нова версія: «🩺 Стан таблиці» підкаже, як оновитись' },
  { id: 'import', name: '🏦 Після імпорту з банку', when: 'після імпорту за розкладом (' + IMPORT_SLOTS + ')',
    what: 'нові операції з категоріями, сьогодні списано, «мої» й картка, бюджети цих категорій, чернетки. Щоб бачити витрати одразу, а не наступного ранку',
    conds: [NT_NEW, NT_ALWAYS], pics: 1 },
  { id: 'importFail', name: '⚠️ Імпорт не вдався', when: 'коли імпорт за розкладом упав', what: 'причина і коли повторить сам (до трьох разів)', conds: [NT_ALWAYS, NT_FINAL] },
  { id: 'period', name: '🗓 Імпорт за період', when: 'коли довантаження з Mono за кілька місяців закінчилось', what: 'скільки операцій прийшло і за які місяці', pics: 1 },
  { id: 'week', name: '📊 Тиждень', when: 'у понеділок після ранкового', what: 'витрати тижня проти попереднього, категорії, непомітні, з ліміту', conds: [NT_ALWAYS, NT_WEEK_OPS],
    pics: 2 },
  { id: 'month', name: '📅 Місяць', when: '1-го числа після ранкового', what: 'підсумок минулого місяця (місяць записується в «Історію місяців» і без повідомлення)',
    pics: 2 },
  { id: 'planfact', name: '📏 План і факт', when: '1-го числа після «📅 Місяць» (якщо минулого місяця були виконані регулярні плани)',
    what: 'де регулярні платежі й надходження минулого місяця розійшлися з планом: скільки й на скільки %, раніше чи пізніше, прострочені, яку суму чи день ' +
      'поставити на «' + PAY_SHEET + '». Щоб плани ставали точнішими', pics: 1 },
  { id: 'update', name: '🛠 Таблицю оновлено', when: 'коли нова версія коду застосувала кроки таблиці', what: 'що змінилось і копія перед змінами; помилка оновлення', conds: [NT_ALWAYS, NT_ERR] },
];

let NT_CACHE_ = null;
/**
 * Аркуш раз на запуск: { set: { mode, hour, voice }, by: { id: { on, cond, row, pic } } }. Рядки шукає за id в колонці G, хоч де вони стоять (до версії 58
 * таблиця починалась на два рядки вище). Аркуша чи вибору немає: «Картинка», 7:00, рядок «коли горить» увімкнено. Аркуш без колонки «Графік»: pic = true.
 */
function ntRead_(sh) {
  const out = { set: { mode: NT_MODE.pic, hour: TG_HOUR, voice: true }, by: {} }, w = sh ? Math.min(sh.getMaxColumns(), NT_W) : 0;
  if (w < NT_ID_COL) return out;
  const v = sh.getRange(1, 1, Math.min(sh.getMaxRows(), NT_FIRST + NT.length + 10), w).getValues();
  const at = a1 => v[Number(a1.slice(1)) - 1][colNum_(a1.charAt(0)) - 1], mode = String(at(NT_MODE_CELL)).trim(), h = String(at(NT_HOUR_CELL)).match(/^о (\d{1,2}):00$/);
  if (NT_MODES.indexOf(mode) >= 0) out.set.mode = mode;
  if (h && Number(h[1]) < 24) out.set.hour = Number(h[1]);
  if (NT_MODES.indexOf(mode) >= 0) out.set.voice = String(at(NT_VOICE_CELL)).trim() !== MOD_NO;
  v.forEach((r, i) => {
    const id = String(r[NT_ID_COL - 1] || '').trim();
    if (ntDef_(id)) out.by[id] = { on: String(r[3]).trim() !== MOD_NO, cond: String(r[4] || '').trim(), row: i + 1, pic: w < NT_PIC_COL || String(r[NT_PIC_COL - 1]).trim() !== MOD_NO };
  });
  return out;
}
function ntAll_(ss) { return NT_CACHE_ || (NT_CACHE_ = ntRead_((ss || SpreadsheetApp.getActive()).getSheetByName(NOTIFY_SHEET))); }
/** { id: { on, cond, row, pic } } */
function ntConf_(ss) { return ntAll_(ss).by; }
/** { mode, hour, voice } */
function ntSet_(ss) { return ntAll_(ss).set; }
function ntDef_(id) { return NT.find(x => x.id === id) || null; }
/** Надсилати це сповіщення (чи показувати блок ранкового)? Немає рядка: так. */
function ntOn_(id, ss) { const c = ntConf_(ss)[id]; return c ? c.on : true; }
/** Додавати до цього сповіщення графік картинкою? Сповіщенню графік не відповідає: ні. Немає рядка чи колонки «Графік»: так. */
function ntPicOn_(id, ss) { const d = ntDef_(id); if (!d || !d.pics) return false; const c = ntConf_(ss)[id]; return c ? c.pic : true; }
/** Умова рядка (не зі списку чи порожньо: типова, перша зі списку). */
function ntCond_(id, ss) {
  const d = ntDef_(id), c = ntConf_(ss)[id], list = d && d.conds ? d.conds : [];
  return c && list.indexOf(c.cond) >= 0 ? c.cond : list[0] || '';
}

/** «Останнє» рядка: коли надіслано чи чому пропущено. */
function ntMark_(ss, id, text) {
  try {
    const c = ntConf_(ss)[id], sh = ss.getSheetByName(NOTIFY_SHEET);
    if (!c || !sh) return;
    const t = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'dd.MM HH:mm') + ' ' + text;
    sh.getRange(c.row, 6).setValue(t);
    if (text.indexOf('⏭') !== 0) { PropertiesService.getDocumentProperties().setProperty('nt_last', t + ' · ' + ntDef_(id).name); ntStatus_(ss); }   // останнє надіслане: угорі аркуша
  } catch (e) { /* позначка не критична */ }
}

/**
 * Чиста функція: чи пропустити сповіщення і чому. id, on, cond і факти: { alerts, yOps, ops, final, weekOps, err }. → '' (надсилати) або причина.
 */
function ntSkipWhy_(id, on, cond, f) {
  if (!on) return 'вимкнено на «' + NOTIFY_SHEET + '»';
  f = f || {};
  if (id === 'morning' && cond === NT_ALERTS && !f.alerts) return 'тривог немає';
  if (id === 'morning' && cond === NT_YDAY && !f.yOps) return 'учора операцій не було';
  if (id === 'import' && cond === NT_NEW && !f.ops) return 'нових операцій немає';
  if (id === 'importFail' && cond === NT_FINAL && !f.final) return 'повторить сам';
  if (id === 'week' && cond === NT_WEEK_OPS && !f.weekOps) return 'за тиждень операцій не було';
  if (id === 'update' && cond === NT_ERR && !f.err) return 'оновлено без помилок';
  return '';
}
/** Те саме з аркуша, для текстів: поза режимом «Усе» текстів немає. */
function ntSkip_(ss, id, f) {
  const mode = ntSet_(ss).mode;
  return mode !== NT_MODE.all ? 'режим «' + mode + '»' : ntSkipWhy_(id, ntOn_(id, ss), ntCond_(id, ss), f);
}

/* ---------- аркуш ---------- */

/** Аркуш «🔔 Сповіщення» (новий чи оновлення рядків): ваші вибори вгорі, «Надсилати», «Умова» й «Графік» лишаються за id, решта пишеться заново. → sh */
function buildNotify_(ss) {
  const sh = ensureSize_(sheetOf_(ss, NOTIFY_SHEET), NT_FIRST + NT.length + 3, NT_W), was = ntRead_(sh).set;
  const keep = {};
  if (sh.getLastRow() > 1) sh.getRange(1, 1, Math.min(sh.getMaxRows(), NT_FIRST + NT.length + 10), NT_W).getValues().forEach(r => {
    const id = String(r[NT_ID_COL - 1] || '').trim();
    if (ntDef_(id)) keep[id] = [r[3], r[4], r[5], r[NT_PIC_COL - 1]];
  });
  try { sh.showRows(1, NT_FIRST + NT.length + 3); } catch (e) { /* рядки й так видно */ }
  const top = sh.getRange(1, 1, NT_FIRST, NT_W);                       // до версії 58 тут був опис, стан, заголовок і перший рядок таблиці
  top.clearContent().clearDataValidations();
  top.setBackground(null).setFontColor('#202124').setFontWeight('normal').setFontSize(10).setWrap(false).setHorizontalAlignment('left').setVerticalAlignment('middle');
  [4, 5].forEach(r => [5, NT_PIC_COL].forEach(c => sh.getRange(r, c).setNote('')));
  sh.getRange(1, 1).setValue('🔔 Сповіщення в Telegram').setFontWeight('bold').setFontSize(14);
  sh.getRange(NT_HOUR_CELL).setNumberFormat('@');
  sh.getRange(2, 1, 3, 2).setValues([['Режим', was.mode], ['Година', ntHour_(was.hour)], ['Рядок, коли горить', was.voice ? MOD_YES : MOD_NO]]);
  setF_(sh.getRange(2, 3), [['=IF($B$2="' + NT_MODE.quiet + '","' + NT_MODE_WHAT[NT_MODE.quiet] + '",IF($B$2="' + NT_MODE.all + '","' + NT_MODE_WHAT[NT_MODE.all] + '","' +
    NT_MODE_WHAT[NT_MODE.pic] + '"))']]);
  sh.getRange(3, 3, 2, 1).setValues([['коли приходить щоденне (Google запускає не хвилина в хвилину: ± 15 хв)'], [NT_VOICE_WHAT]]);
  sh.getRange(2, 1, 3, 1).setFontWeight('bold');
  sh.getRange(2, 2, 3, 1).setFontWeight('bold').setHorizontalAlignment('center').setBackground('#fff2cc');
  sh.getRange(2, 3, 3, 1).setFontColor('#5f6368');
  const V = () => SpreadsheetApp.newDataValidation();
  [[NT_MODE_CELL, NT_MODES], [NT_HOUR_CELL, NT_HOURS.map(ntHour_)], [NT_VOICE_CELL, [MOD_YES, MOD_NO]]]
    .forEach(x => sh.getRange(x[0]).setDataValidation(V().requireValueInList(x[1]).setAllowInvalid(false).build()));
  sh.getRange(NT_HEAD, 1, 1, NT_W).setValues([NT_COLS]).setFontWeight('bold').setWrap(true).setBackground(HDR_HEAD_BG).setFontColor(HDR_HEAD_FG)
    .setHorizontalAlignment('center').setVerticalAlignment('middle');
  const n = NT.length, rows = NT.map(x => {
    const k = keep[x.id], conds = x.conds || [];
    const on = k && (k[0] === MOD_YES || k[0] === MOD_NO) ? k[0] : MOD_YES, cond = k && conds.indexOf(String(k[1])) >= 0 ? k[1] : conds[0] || '';
    const pic = !x.pics ? '' : k && (k[3] === MOD_YES || k[3] === MOD_NO) ? k[3] : MOD_YES;
    return [x.name, x.when, x.what, on, cond, k ? k[2] : '', x.id, pic];
  });
  const old = sh.getLastRow() >= NT_FIRST + n ? sh.getLastRow() - NT_FIRST - n + 1 : 0;
  if (old > 0) sh.getRange(NT_FIRST + n, 1, old, NT_W).clearContent().clearDataValidations();
  const body = sh.getRange(NT_FIRST, 1, n, NT_W);
  body.clearDataValidations();
  body.setValues(rows);
  sh.getRange(NT_FIRST, 4, n, 1).setDataValidation(V().requireValueInList([MOD_YES, MOD_NO]).setAllowInvalid(false).build());
  NT.forEach((x, i) => { if (x.conds) sh.getRange(NT_FIRST + i, 5).setDataValidation(V().requireValueInList(x.conds).setAllowInvalid(false).build()); });
  NT.forEach((x, i) => { if (x.pics) sh.getRange(NT_FIRST + i, NT_PIC_COL).setDataValidation(V().requireValueInList([MOD_YES, MOD_NO]).setAllowInvalid(false).build()); });
  body.setVerticalAlignment('top').setFontSize(10).setFontColor('#202124').setFontWeight('normal').setBackground(null);
  sh.getRange(NT_FIRST, 3, n, 1).setWrap(true);
  sh.getRange(NT_FIRST, 2, n, 1).setWrap(true).setFontColor('#5f6368');
  sh.getRange(NT_FIRST, 6, n, 1).setFontColor('#5f6368');
  NT.forEach((x, i) => {
    const r = NT_FIRST + i;
    if (x.part) sh.getRange(r, 1).setFontColor('#3c4043');
    else sh.getRange(r, 1, 1, NT_ID_COL - 1).setFontWeight('bold').setBackground('#f3e8fd');
    if (!x.conds) sh.getRange(r, 5).setValue('').setBackground('#f8f9fa');
    else sh.getRange(r, 5).setBackground('#fff2cc');
    sh.getRange(r, 4).setBackground('#fff2cc');
    if (x.pics) sh.getRange(r, NT_PIC_COL).setFontWeight('bold').setBackground('#fff2cc');            // «Графік»: лише де сповіщенню відповідає графік
    else if (!x.part) sh.getRange(r, NT_PIC_COL).setBackground('#f8f9fa');
  });
  [[1, 230], [2, 230], [3, 430], [4, 90], [5, 230], [6, 220], [NT_PIC_COL, 90]].forEach(x => { try { sh.setColumnWidth(x[0], x[1]); } catch (e) { /* ширина не критична */ } });
  try { sh.hideColumns(NT_ID_COL, 1); } catch (e) { /* службова колонка */ }
  try { sh.showColumns(NT_PIC_COL, 1); } catch (e) { /* нова колонка поруч зі схованою */ }
  sh.getRange(NT_HEAD, 5).setNote('Наприклад, «' + NT_NEW + '» для імпорту: якщо з банку нічого не прийшло, повідомлення не буде.');
  try { sh.getRange(NT_HEAD, NT_PIC_COL).setNote(ntPicNote_()); } catch (e) { /* підказка не критична */ }
  NT_CACHE_ = null;
  ntRowsShow_(ss);
  ntStatus_(ss);
  return sh;
}

/** Таблицю сповіщень видно лише в режимі «Усе»: в інших вона ні на що не впливає. */
function ntRowsShow_(ss) {
  const sh = ss.getSheetByName(NOTIFY_SHEET), n = NT.length + 1;
  if (!sh || sh.getMaxRows() < NT_HEAD + n) return;
  const all = ntSet_(ss).mode === NT_MODE.all;
  try {
    if (all) sh.showRows(NT_HEAD, n); else sh.hideRows(NT_HEAD, n);
    sh.setFrozenRows(all ? NT_HEAD : 0);
  } catch (e) { /* вигляд не критичний */ }
}

/** Змінили режим, годину чи «коли горить» (аркуш або панель): рядки таблиці, стан і розклад на нову годину. Розклад ставить лише повний запуск (не onEdit). */
function ntApply_(ss) {
  NT_CACHE_ = null;
  ntRowsShow_(ss);
  if (tgReady_()) morningSlotFix_(ss);
  ntStatus_(ss);
  PropertiesService.getDocumentProperties().deleteProperty('nt_edit');
}
/** З mbsTick: лише якщо аркуш правили. */
function ntIfEdited_(ss) {
  if (!PropertiesService.getDocumentProperties().getProperty('nt_edit')) return null;
  ntApply_(ss);
  return true;
}
/** Правка аркуша (onEdit): вибори вгорі одразу міняють вигляд; розклад на нову годину поставить найближчий запуск (до 15 хв). */
function ntEdit_(e) {
  NT_CACHE_ = null;
  if (e.range.getRow() > 4) return;
  const ss = e.range.getSheet().getParent();
  PropertiesService.getDocumentProperties().setProperty('nt_edit', '1');
  ntRowsShow_(ss);
}

/** Підказка до колонки «Графік»: які графіки до якого сповіщення. */
function ntPicNote_() {
  return ['Картинка графіка окремим тихим повідомленням одразу після тексту: вона показує те саме, про що текст, а головні цифри стоять у підписі під нею. «' +
      MOD_NO + '»: без картинки.', '']
    .concat(NT.filter(x => x.pics).map(x => x.name + ': ' + tgpWhat_(x.id)))
    .concat(['', 'Для графіка ще немає даних або його немає у вашій таблиці (без модуля ліміту, бюджетів, груп чи «чорних дір»): береться наступний за змістом.',
      'Подивитись усі одразу: меню «🧰 Ще → 📨 Telegram зараз → 🖼 Графіки (перевірка)».']).join('\n');
}

/** Рядок 5: чи підключено Telegram (без нього сповіщень немає взагалі) і що надіслано востаннє. */
function ntStatus_(ss) {
  const sh = ss.getSheetByName(NOTIFY_SHEET);
  if (!sh || sh.getMaxRows() < NT_STATE_ROW) return;
  let t;
  try {
    const last = PropertiesService.getDocumentProperties().getProperty('nt_last');
    t = !modOn_('tg') ? '📨 Модуль «📨 Telegram» вимкнено: сповіщень немає (' + MOD_WHERE + ').' : tgConnected_() ? '📨 Telegram підключено ✓' + (last ? ' · останнє: ' + last : '') :
      '📨 Telegram ще не підключено: «🚀 Підключення», крок 2.';
  } catch (e) { t = ''; }
  sh.getRange(NT_STATE_ROW, 1).setValue(t).setFontColor(/✓/.test(t) ? '#146c2e' : '#a50e0e').setWrap(false);
}

/** Версія 32: аркуш «🔔 Сповіщення» на виду після «charts_mob»; «⚡ Швидке підключення» сховано (його читає ШІ). Ваші дані не змінюються. */
function stepNotify32_(ss) {
  const had = !!ss.getSheetByName(NOTIFY_SHEET), sh = buildNotify_(ss);
  try {
    const mob = ss.getSheetByName(MOB_SHEET);
    if (mob && ss.setActiveSheet && ss.moveActiveSheet && sh.getIndex) { ss.setActiveSheet(sh); ss.moveActiveSheet(mob.getIndex() + 1); }
    const j = ss.getSheetByName(JOURNAL);
    if (j && ss.setActiveSheet) ss.setActiveSheet(j);
  } catch (e) { /* порядок вкладок не критичний */ }
  sheetsVisibility_(ss);
  try { if (modOn_('backup') && PropertiesService.getDocumentProperties().getProperty('prot') === 'on') applyProtection_(ss); } catch (e) { /* захист не критичний */ }
  return [(had ? 'Аркуш «' + NOTIFY_SHEET + '» оновлено' : 'Новий аркуш «' + NOTIFY_SHEET + '»') + ': кожне сповіщення Telegram рядком, «так» / «ні» й умова ' +
    '(скажімо, після імпорту лише якщо є нові операції).', '«' + START_SHEET + '» тепер схований: його читає ШІ (напишіть Gemini: «Прочитай аркуш «' + START_SHEET +
    '» і налаштуй зі мною таблицю»). На виду: «' + VISIBLE_SHEETS.join('», «') + '».'];
}
