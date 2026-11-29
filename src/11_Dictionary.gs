/** 11_Dictionary.gs: «Довідник» (категорії, типи, групи, «чорні діри», причини з ліміту) і «Налаштування». */

/*
 * Довідник, колонки:
 *   A категорія · B тип (Витрати, Заощадження, Податки, Борги, Надходження, Резерв, Корекція +, Корекція −)
 *   C група (як рядки підсумків на «Місяцях») · D непомітна («чорна діра», якщо вся категорія така)
 *   E мої гроші: «надходження» (дохід, що наповнює «мої» гроші місяця) або «відкладення» (відкладено на погашення ліміту)
 *   F план на місяць, ₴ · G чий бюджет (порожньо: спільний; ім'я учасника: особистий)
 *   I «чорні діри» (список) · J що туди входить · K причини, чому з ліміту (список)
 * Стартовий набір нейтральний: людина змінює його під себе (назви можна перейменовувати, формули тримаються).
 */

const DICT_START = [
  // [категорія, тип, група, непомітна, мої гроші]
  ['Продукти', T_SPEND, '🍎 Їжа'], ['Кафе й ресторани', T_SPEND, '🍎 Їжа'], ['Доставка їжі', T_SPEND, '🍎 Їжа', '🛵 Доставка'],
  ['Кава та перекуси', T_SPEND, '🍎 Їжа', '☕ Кава та перекуси'],
  ['Комуналка', T_SPEND, '🏠 Дім'], ['Оренда житла', T_SPEND, '🏠 Дім'], ['Дім і побут', T_SPEND, '🏠 Дім'], ['Інтернет і зв\'язок', T_SPEND, '🏠 Дім'],
  ['Транспорт', T_SPEND, '🚗 Транспорт'], ['Пальне', T_SPEND, '🚗 Транспорт'], ['Таксі', T_SPEND, '🚗 Транспорт', '🚕 Таксі'],
  ['Здоров\'я й аптека', T_SPEND, '💊 Здоров\'я й догляд'], ['Краса й догляд', T_SPEND, '💊 Здоров\'я й догляд'], ['Спорт', T_SPEND, '💊 Здоров\'я й догляд'],
  ['Діти', T_SPEND, '👨‍👩‍👧 Діти й тварини'], ['Тварини', T_SPEND, '👨‍👩‍👧 Діти й тварини'],
  ['Одяг і взуття', T_SPEND, '🛍 Покупки'], ['Техніка', T_SPEND, '🛍 Покупки'], [CAT_PROM, T_SPEND, '🛍 Покупки'], [CAT_MONO, T_SPEND, '🛍 Покупки'], [CAT_NP, T_SPEND, '🛍 Покупки'], ['Дрібні покупки', T_SPEND, '🛍 Покупки', '🛒 Дрібні імпульсивні покупки'],
  ['Розваги', T_SPEND, '🎉 Розваги й подарунки'], ['Подарунки', T_SPEND, '🎉 Розваги й подарунки'], ['Подорожі', T_SPEND, '🎉 Розваги й подарунки'],
  ['Підписки', T_SPEND, '📱 Підписки й навчання', '🔁 Підписки'], ['Навчання', T_SPEND, '📱 Підписки й навчання'],
  ['Благодійність', T_SPEND, '🤝 Благодійність'], [CAT_CASH, T_SPEND, '📦 Інше'], ['Інші витрати', T_SPEND, '📦 Інше'],
  ['Заощадження', T_SAVE, '💰 Заощадження'], [CAT_SELF, T_SAVE, '💰 Заощадження'], [CAT_INVEST, T_SAVE, '💰 Заощадження'], ['Резерв на податки', T_SAVE, '💰 Заощадження'],
  ['Єдиний податок', T_TAX, '🧾 ФОП і податки'], ['ЄСВ', T_TAX, '🧾 ФОП і податки'], ['Військовий збір', T_TAX, '🧾 ФОП і податки'],
  ['Кредит / розстрочка', T_DEBT, '💳 Борги'], ['Повернення боргу', T_DEBT, '💳 Борги'], ['Комісії й відсотки банку', T_SPEND, '📦 Інше', '🏦 Банківські комісії'],   // версія 33: витрата, не борг
  ['Зарплата', T_IN, '💵 Надходження', '', MINE_IN], ['Дохід ФОП', T_IN, '💵 Надходження', '', MINE_IN],
  ['Мені повернули борг', T_IN, '💵 Надходження', '', MINE_IN], ['Інші надходження', T_IN, '💵 Надходження', '', MINE_IN],
  ['Переказ з власного рахунку', T_IN, '💵 Надходження', '', MINE_IN], ['Отримано в борг / кредит', T_IN, '💵 Надходження'],
  ['Нерозподілені надходження (до розбору)', T_CORR_IN, '❓ До розбору'], ['Нерозподілені списання (до розбору)', T_CORR_OUT, '❓ До розбору'],
  ['🎯 На погашення ліміту', T_RESERVE, '🎯 Погашення ліміту', '', MINE_SET_ASIDE],
  [CAT_TRANSFER, '', '↔ Перекази'], [CAT_OWN_MOVE, '', '↔ Перекази'],
];
const HOLES_START = [
  ['☕ Кава та перекуси', 'кава, снеки, дрібні перекуси дорогою'], ['🛵 Доставка', 'доставка їжі разом зі збором і чайовими'],
  ['🔁 Підписки', 'сервіси, що списуються щомісяця'], ['🚕 Таксі', 'поїздки за звичкою'],
  ['🛒 Дрібні імпульсивні покупки', 'дрібниці (маркетплейси тощо)'], ['🏦 Банківські комісії', 'комісії, плата за ліміт і картку'],
];
const REASONS_START = ['🚨 Непередбачене / терміново', '📅 Не вистачило до зарплати', '🛒 Імпульс / не втримався', '📦 Планова велика покупка',
  '🏥 Здоров\'я', '🛠️ Ремонт / поломка', '🎁 Подарунки / свята', '✈️ Відпочинок', '💳 Платіж за кредитом / розстрочкою', 'Інше'];

function buildDictionary_(ss) {
  const sh = sheetOf_(ss, DICT_SHEET);
  sh.getRange(1, 1).setValue('📚 Довідник').setFontWeight('bold').setFontSize(14);
  sh.getRange(2, 1).setValue('Категорії: назва, тип, група, «чорна діра», чи наповнює «мої гроші», план на місяць. Змінюйте під себе.').setFontColor('#5f6368');
  sh.getRange(4, 1, 1, 7).setValues([['Категорія', 'Тип', 'Група', 'Непомітна («чорна діра»)', 'Мої гроші', 'План на місяць, ₴', 'Чий бюджет']]).setFontWeight('bold');
  sh.getRange(4, 9, 1, 3).setValues([['«Чорні діри»', 'Що сюди входить', 'Чому з ліміту']]).setFontWeight('bold');
  const n = D_LAST - D_FIRST + 1;
  const rows = [];
  for (let i = 0; i < n; i++) { const x = DICT_START[i] || []; rows.push([x[0] || '', x[1] || '', x[2] || '', x[3] || '', x[4] || '', '']); }
  sh.getRange(D_FIRST, 1, n, 6).setValues(rows);
  const nh = D_HOLES_LAST - D_HOLES_FIRST + 1, holes = [];
  for (let i = 0; i < nh; i++) holes.push(HOLES_START[i] || ['', '']);
  sh.getRange(D_HOLES_FIRST, 9, nh, 2).setValues(holes);
  const nr = D_REASONS_LAST - D_REASONS_FIRST + 1, rs = [];
  for (let i = 0; i < nr; i++) rs.push([REASONS_START[i] || '']);
  sh.getRange(D_REASONS_FIRST, 11, nr, 1).setValues(rs);
  sh.getRange('B' + D_FIRST + ':B' + D_LAST).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(TYPES).setAllowInvalid(false).build());
  sh.getRange('E' + D_FIRST + ':E' + D_LAST).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList([MINE_IN, MINE_SET_ASIDE]).setAllowInvalid(false).build());
  sh.getRange('D' + D_FIRST + ':D' + D_LAST).setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInRange(sh.getRange('I' + D_HOLES_FIRST + ':I' + D_HOLES_LAST)).setAllowInvalid(true).build());
  sh.getRange('F' + D_FIRST + ':F' + D_LAST).setNumberFormat('#,##0');
  dictWhoRule_(ss, sh);
  sh.setFrozenRows(4);
  return sh;
}

/** «Чий бюджет»: список учасників з «Налаштувань». */
function dictWhoRule_(ss, sh) {
  const set = ss.getSheetByName(SETTINGS_SHEET);
  if (set) sh.getRange('G' + D_FIRST + ':G' + D_LAST).setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInRange(set.getRange('B' + SET_MEMBERS_FIRST + ':B' + (SET_MEMBERS_FIRST + SET_MEMBERS_N - 1))).setAllowInvalid(true).build());
}

/** Оновлення «Довідника» (версія 18): категорії «Заплати собі» й «Інвестиції» (тип «Заощадження») у вільні рядки; ваші не чіпає. */
function dictSelfInvest_(ss) { return dictAddCats_(ss, [[CAT_SELF, T_SAVE, '💰 Заощадження'], [CAT_INVEST, T_SAVE, '💰 Заощадження']]); }

/** Категорії [назва, тип, група] у вільні рядки «Довідника», якщо таких назв ще немає. → [повідомлення] */
function dictAddCats_(ss, cats) {
  const sh = ss.getSheetByName(DICT_SHEET), out = [];
  if (!sh) return out;
  const names = sh.getRange(D_FIRST, 1, D_LAST - D_FIRST + 1, 1).getValues().map(r => String(r[0]).trim());
  cats.forEach(c => {
    if (names.indexOf(c[0]) >= 0) return;
    const free = names.findIndex(n => !n);
    if (free < 0) { out.push('⚠️ у «' + DICT_SHEET + '» немає вільного рядка для «' + c[0] + '»'); return; }
    sh.getRange(D_FIRST + free, 1, 1, 3).setValues([c]); names[free] = c[0]; out.push('категорія «' + c[0] + '»');
  });
  return out;
}

/** Оновлення наявного «Довідника» (версія 5): колонка «Чий бюджет» і нові службові категорії; ваші рядки не змінюються. */
function dictUpgrade_(ss) {
  const sh = ss.getSheetByName(DICT_SHEET), out = [];
  if (!sh) return out;
  if (String(sh.getRange('G4').getValue()) !== 'Чий бюджет') { sh.getRange('G4').setValue('Чий бюджет').setFontWeight('bold'); dictWhoRule_(ss, sh); out.push('колонка «Чий бюджет»'); }
  const names = sh.getRange(D_FIRST, 1, D_LAST - D_FIRST + 1, 1).getValues().map(r => String(r[0]).trim());
  [[CAT_OWN_MOVE, '', '↔ Перекази']].forEach(c => {
    if (names.indexOf(c[0]) >= 0) return;
    const free = names.findIndex(n => !n);
    if (free < 0) return;
    sh.getRange(D_FIRST + free, 1, 1, 3).setValues([c]); names[free] = c[0]; out.push('категорія «' + c[0] + '»');
  });
  return out;
}

/**
 * Версія 33: «Комісії й відсотки банку» тепер тип «Витрати» (група «📦 Інше»), не «Борги»: комісія за переказ це витрата.
 * Лише якщо в «Довіднику» досі шаблонне «Борги» / «💳 Борги» (ваше власне не чіпаємо). → чи змінено
 */
function dictFeeSpend_(ss) {
  const d = ss.getSheetByName(DICT_SHEET);
  if (!d) return false;
  const v = d.getRange(D_FIRST, 1, D_LAST - D_FIRST + 1, 3).getValues(), i = v.findIndex(r => String(r[0]).trim() === CAT_FEE_NAME);
  if (i < 0 || String(v[i][1]).trim() !== T_DEBT || String(v[i][2]).trim() !== '💳 Борги') return false;
  d.getRange(D_FIRST + i, 2, 1, 2).setValues([[T_SPEND, '📦 Інше']]);
  return true;
}
const CAT_FEE_NAME = 'Комісії й відсотки банку';

const SET_BDAY_LABEL = 'Бюджетний місяць: від зарплати до зарплати. День зарплати (сам з «Регулярних»)';
function buildSettings_(ss) {
  const sh = sheetOf_(ss, SETTINGS_SHEET), tz = ss.getSpreadsheetTimeZone();
  const now = new Date(), first = Utilities.parseDate(Utilities.formatDate(now, tz, 'yyyy-MM') + '-01', tz, 'yyyy-MM-dd');
  sh.getRange(1, 1).setValue('⚙️ Налаштування').setFontWeight('bold').setFontSize(14);
  sh.getRange(3, 1, 1, 2).setValues([['Що', 'Значення']]).setFontWeight('bold');
  sh.getRange(4, 1, 6, 2).setValues([
    ['Старт обліку «моїх грошей» (перше число місяця)', first],
    [SET_BDAY_LABEL, 25],
    ['Орієнтир погашення ліміту на місяць, ₴', 0],
    ['Картка (кредитна з лімітом / дебетова)', CARD_CREDIT],
    ['Тривога в Telegram, якщо прогноз «доступно з лімітом» нижчий за, ₴', 5000],
    ['Шаблон: версія', TEMPLATE_VERSION],
  ]);
  settingsRate_(sh);
  sh.getRange(SET.start).setNumberFormat('dd.mm.yyyy');
  sh.getRange(SET.card).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList([CARD_CREDIT, CARD_DEBIT]).setAllowInvalid(false).build());
  sh.getRange(11, 1).setValue('Токени банку й Telegram тут не зберігаються: лише в налаштуваннях скрипта у вашому Google-акаунті (меню «🚀 Підключення»).')
    .setFontColor('#5f6368');
  settingsFamily_(sh);
  settingsExtra_(sh);
  settingsRules_(sh);
  settingsAutoFact_(sh);
  const r = Number(SET_MARK_CELL.slice(1));
  sh.getRange(SET_MARK_CELL).setValue(TEMPLATE_MARK).setFontColor('#ffffff');   // мітка шаблону (див. 01_Guard.gs)
  sh.hideRows(r, 1);
  return sh;
}

/** Блок «Сім'я» на «Налаштуваннях»: режим, до 5 учасників, «спільне» і «уся сім'я» (службові пункти списків). */
function settingsFamily_(sh) {
  sh.getRange(12, 1).setValue('Сім\'я').setFontWeight('bold');
  sh.getRange(13, 1, 1, 2).setValues([['Режим (одна людина / сім\'я)', MODE_SOLO]]);
  sh.getRange(SET.mode).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList([MODE_SOLO, MODE_FAMILY]).setAllowInvalid(false).build());
  const rows = [];
  for (let i = 0; i < SET_MEMBERS_N; i++) rows.push(['Учасник ' + (i + 1) + ' (як у колонці «Хто»)', '']);
  sh.getRange(SET_MEMBERS_FIRST, 1, SET_MEMBERS_N, 2).setValues(rows);
  sh.getRange(SET_SHARED_ROW, 1, 2, 2).setValues([['Спільне (для колонки «Хто»)', WHO_SHARED], ['Уся сім\'я (для «Місяців»)', WHO_ALL]]);
  sh.getRange(SET_SHARED_ROW, 1, 2, 2).setFontColor('#5f6368');
}

/** Рядок 10: ставка комісії за переказ з кредитного ліміту (для грейсу, модуль «💳 Кредитний ліміт і грейс»). Mono ставить сам за видом картки. */
const SET_RATE_LABEL = 'Комісія за переказ з кредитного ліміту (грейс). Mono ставить сама за видом картки: Platinum 3,5 %, інші 4 %; змінили: лишається ваша';
function settingsRate_(sh) {
  sh.getRange(10, 1, 1, 2).setValues([[SET_RATE_LABEL, 0.035]]);
  sh.getRange(SET.rate).setNumberFormat('0.0%');
}

const ADV_LEVELS = ['підсумки', 'категорії', 'операції'];
/** Рядки 22…24: радник Gemini (рівень деталей знімка) і нагадування «Підтримати автора». */
function settingsExtra_(sh) {
  sh.getRange(22, 1).setValue('Радник і нагадування').setFontWeight('bold');
  sh.getRange(23, 1, 2, 2).setValues([['Знімок для радника Gemini: рівень деталей (підсумки / категорії / операції без коментарів)', ADV_LEVELS[1]],
    ['Нагадування «❤️ Підтримати автора» (раз після першого місяця й рядок у підсумку місяця раз на квартал)', 'так']]);
  sh.getRange(SET.advisor).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(ADV_LEVELS).setAllowInvalid(false).build());
  sh.getRange(SET.support).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['так', 'ні']).setAllowInvalid(false).build());
}

const ADV_PRIO = ['не вказано', 'закрити кредитний ліміт без комісії до строку грейсу', 'зібрати подушку безпеки', 'швидше закрити борги й розстрочки',
  'відкладати на мету чи велику покупку'];
const ADV_RULES_HEAD = 'Мої правила для радника Gemini', ADV_RULES_MAX = 500;
/** Рядки 26…33: «Мої правила для радника Gemini» (щодня йдуть у знімок, розділ «Мої правила»). Ваші значення не змінюються. */
function settingsRules_(sh) {
  sh.getRange(26, 1).setValue(ADV_RULES_HEAD).setFontWeight('bold');
  sh.getRange(27, 1, 6, 2).setValues([
    ['Мій пріоритет №1', ADV_PRIO[0]],
    ['Подушка: відкладати від кожного доходу, % (0: не відкладаю)', 0],
    ['Не опускатися нижче (запас на картці), ₴ (0: без запасу)', 0],
    ['Розстрочки й кредити: обов\'язкові платежі (так / ні)', 'так'],
    ['ФОП: відкладати з доходу ФОП на податки, % (0: як за планом «ФОП»)', 0],
    ['Ще мої правила (вільний текст, до ' + ADV_RULES_MAX + ' знаків)', ''],
  ]);
  const list = l => SpreadsheetApp.newDataValidation().requireValueInList(l).setAllowInvalid(false).build();
  const pct = () => SpreadsheetApp.newDataValidation().requireNumberBetween(0, 1).setAllowInvalid(false).build();
  sh.getRange(SET.prio).setDataValidation(list(ADV_PRIO));
  sh.getRange(SET.debtsMust).setDataValidation(list(['так', 'ні']));
  [SET.cushion, SET.fopPct].forEach(a => sh.getRange(a).setNumberFormat('0%').setDataValidation(pct()));
  sh.getRange(SET.floor).setNumberFormat('#,##0');
  sh.getRange(SET.rules).setWrap(true);
  sh.getRange(33, 1).setValue('Ці рядки щодня потрапляють у знімок для Gemini (розділ «Мої правила»). Без номерів карток, IBAN, паролів і токенів: довгі числа в знімку стають «…». ' +
    'Заповнити зручніше в «🚀 Підключення», крок 4.').setFontColor('#5f6368');
}

const AUTO_FACT_LABEL = 'Операції з банку з визначеною категорією: одразу «✅ факт» (так / ні)';
/** Рядок 35: банк визначив категорію (правило, між своїми, план, історія) → одразу «✅ факт»; «в обробці» лишаються чернетками. */
function settingsAutoFact_(sh) {
  sh.getRange(35, 1, 1, 3).setValues([[AUTO_FACT_LABEL, 'так', '«ні»: усе з банку приходить «🏦 чернеткою», як раніше. Червоні перекази, порожня категорія й «⏳ в обробці»: завжди чернетки.']]);
  sh.getRange(SET.autoFact).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['так', 'ні']).setAllowInvalid(false).build());
  sh.getRange(35, 3).setFontColor('#5f6368');
}
/** Оновлення наявних «Налаштувань» (версія 14): рядок «одразу «✅ факт»», якщо його ще немає. */
function settingsAutoFactUpgrade_(ss) {
  const sh = ss.getSheetByName(SETTINGS_SHEET);
  if (!sh || String(sh.getRange('A35').getValue()) === AUTO_FACT_LABEL) return [];
  settingsAutoFact_(sh);
  return ['«' + SETTINGS_SHEET + '», B35: операції з банку з визначеною категорією одразу «✅ факт»'];
}
/** Одразу «✅ факт»? Типово так (і коли рядка ще немає). */
function autoFact_(ss) {
  const sh = ss.getSheetByName(SETTINGS_SHEET);
  return !sh || String(sh.getRange(SET.autoFact).getValue()).trim() !== 'ні';
}

/** Оновлення наявних «Налаштувань» (версія 11): блок «Мої правила», якщо його ще немає. */
function settingsRulesUpgrade_(ss) {
  const sh = ss.getSheetByName(SETTINGS_SHEET);
  if (!sh || String(sh.getRange('A26').getValue()) === ADV_RULES_HEAD) return [];
  settingsRules_(sh);
  return ['блок «' + ADV_RULES_HEAD + '» на «' + SETTINGS_SHEET + '»'];
}

/** Оновлення наявних «Налаштувань» (версія 6): ставка комісії, радник, нагадування. Ваші значення не змінюються. */
function settingsUpgrade6_(ss) {
  const sh = ss.getSheetByName(SETTINGS_SHEET), out = [];
  if (!sh) return out;
  if (String(sh.getRange('A10').getValue()) === '') { settingsRate_(sh); out.push('ставка комісії (грейс)'); }
  if (String(sh.getRange('A22').getValue()) !== 'Радник і нагадування') { settingsExtra_(sh); out.push('радник і нагадування'); }
  return out;
}

/** Оновлення наявних «Налаштувань» (версія 5): блок «Сім'я», якщо його ще немає. */
function settingsUpgrade_(ss) {
  const sh = ss.getSheetByName(SETTINGS_SHEET);
  if (!sh || String(sh.getRange('A12').getValue()) === 'Сім\'я') return [];
  settingsFamily_(sh);
  return ['блок «Сім\'я» на «Налаштуваннях»'];
}

/** Учасники з «Налаштувань» (без порожніх). У режимі «одна людина»: порожньо. */
function members_(ss) {
  const sh = ss.getSheetByName(SETTINGS_SHEET);
  if (!sh) return [];
  return sh.getRange(SET_MEMBERS_FIRST, 2, SET_MEMBERS_N, 1).getValues().map(r => String(r[0]).trim()).filter(Boolean);
}
function familyMode_(ss) { const sh = ss.getSheetByName(SETTINGS_SHEET); return !!sh && String(sh.getRange(SET.mode).getValue()) === MODE_FAMILY; }

function buildCheckpoints_(ss) {
  const sh = ensureSize_(sheetOf_(ss, CP_SHEET), CP_LAST, 3);
  sh.getRange(1, 1).setValue('🏦 Залишки банку').setFontWeight('bold').setFontSize(14);
  sh.getRange(2, 1).setValue('Контрольні точки: залишок на картці на початок дня (мінус, якщо в кредиті) і кредитний ліміт. Пише імпорт з банку; можна й вручну.')
    .setFontColor('#5f6368');
  sh.getRange(4, 1, 1, 3).setValues([['Дата', 'Залишок на початок дня, ₴', 'Кредитний ліміт, ₴']]).setFontWeight('bold');
  sh.getRange('A' + CP_FIRST + ':A' + CP_LAST).setNumberFormat('dd.mm.yyyy');
  sh.getRange('B' + CP_FIRST + ':C' + CP_LAST).setNumberFormat('#,##0.00');
  sh.setFrozenRows(4);
  return sh;
}
