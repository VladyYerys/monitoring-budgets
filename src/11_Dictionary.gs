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

/** Категорії [назва, тип, група, «чорна діра», мої гроші] (останні дві необов'язково) у вільні рядки «Довідника», якщо таких назв ще немає. → [повідомлення] */
function dictAddCats_(ss, cats) {
  const sh = ss.getSheetByName(DICT_SHEET), out = [];
  if (!sh) return out;
  const names = sh.getRange(D_FIRST, 1, D_LAST - D_FIRST + 1, 1).getValues().map(r => String(r[0]).trim());
  cats.forEach(c => {
    if (names.indexOf(c[0]) >= 0) return;
    const free = names.findIndex(n => !n);
    if (free < 0) { out.push('⚠️ у «' + DICT_SHEET + '» немає вільного рядка для «' + c[0] + '»'); return; }
    sh.getRange(D_FIRST + free, 1, 1, c.length).setValues([c]); names[free] = c[0]; out.push('категорія «' + c[0] + '»');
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

const SET_BDAY_LABEL = 'Бюджетний місяць: від зарплати до зарплати. День зарплати (сам з «Регулярних»)', SET_VERSION_LABEL = 'Шаблон: версія';

/**
 * Версія 0.5.21 (B-07): «Шаблон: версія» («Налаштування», B9) з кожною новою версією коду; раніше писалась лише при створенні таблиці.
 * Лише коли поруч шаблонний підпис (ваше на цьому місці не чіпаємо). Раз на версію коду. → чи записано
 */
function settingsVersionSync_(ss) {
  const dp = PropertiesService.getDocumentProperties();
  if (dp.getProperty('set_version') === TEMPLATE_VERSION) return false;
  const sh = ss.getSheetByName(SETTINGS_SHEET);
  if (!sh) return false;
  const c = sh.getRange(SET.version), lab = String(c.offset(0, -1).getValue() || '').trim();
  let put = false;
  if (lab === SET_VERSION_LABEL && String(c.getValue() || '').trim() !== TEMPLATE_VERSION) { c.setNumberFormat('@').setValue(TEMPLATE_VERSION); put = true; }
  dp.setProperty('set_version', TEMPLATE_VERSION);
  return put;
}

function buildSettings_(ss) {
  const sh = sheetOf_(ss, SETTINGS_SHEET), tz = ss.getSpreadsheetTimeZone();
  const now = new Date(), first = Utilities.parseDate(Utilities.formatDate(now, tz, 'yyyy-MM') + '-01', tz, 'yyyy-MM-dd');
  sh.getRange(1, 1).setValue('⚙️ Налаштування').setFontWeight('bold').setFontSize(14);
  sh.getRange(3, 1, 1, 2).setValues([['Що', 'Значення']]).setFontWeight('bold');
  sh.getRange(SET.version).setNumberFormat('@');                      // версія 0.5.21 (B-07): «0.5.21» текстом, не датою
  sh.getRange(4, 1, 6, 2).setValues([
    ['Старт обліку «моїх грошей» (перше число місяця)', first],
    [SET_BDAY_LABEL, 25],
    ['Орієнтир погашення ліміту на місяць, ₴', 0],
    ['Картка (кредитна з лімітом / дебетова)', CARD_CREDIT],
    ['Тривога в Telegram, якщо прогноз «доступно з лімітом» нижчий за, ₴', 5000],
    [SET_VERSION_LABEL, TEMPLATE_VERSION],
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
  settingsReasons_(sh);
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
const REASONS_AUTO_LABEL = 'Причина «з ліміту» (журнал, H): ставити саму (так / ні)';
/** Рядки 37, 38 (версія 40): причина «з ліміту» сама; «велика покупка» від суми (0: від 15 % надходжень у «мої» за місяць). */
function settingsReasons_(sh) {
  sh.getRange(37, 1, 2, 3).setValues([
    [REASONS_AUTO_LABEL, 'так', 'Ставиться лише в порожню H, коли витрата пішла з ліміту; ваша причина не змінюється. Зітерли: більше не ставиться в цей рядок.'],
    ['«Велика покупка» з ліміту: від суми, ₴ (0: від ' + Math.round(REASON_BIG_SHARE * 100) + ' % надходжень у «мої» за місяць)', 0,
      'Тричі поставили тому самому магазину ту саму причину: далі вона ставиться сама.']]);
  sh.getRange(SET.reasonsAuto).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['так', 'ні']).setAllowInvalid(false).build());
  sh.getRange(SET.bigBuy).setNumberFormat('#,##0');
  sh.getRange(37, 3, 2, 1).setFontColor('#5f6368');
}

/* ---------- причина «з ліміту» сама (версія 40) ---------- */

/*
 * Колонка H журналу («Причина (якщо з ліміту)»): коли витрата пішла з ліміту (W > 0), а H порожня, скрипт ставить причину зі списку
 * «Довідника» (K). Перше, що підійшло:
 *   1) ваша звичка: тому самому магазину (опис банку чи коментар) ви тричі й частіше (≥ 80 %) ставили ту саму причину;
 *   2) кредит / розстрочка чи борг (тип «Борги») → «💳 Платіж за кредитом / розстрочкою»; накопичення (тип «Заощадження»: поповнення банки, «Заплати собі»)
 *      з ліміту → «Інше» (версія 0.5.21: не «не вистачило до зарплати»);
 *   3) категорія: здоров'я → «🏥 Здоров'я», подарунки чи свята → «🎁 Подарунки / свята», подорожі → «✈️ Відпочинок», ремонт → «🛠️ Ремонт / поломка»;
 *   4) велика сума: від суми з «Налаштувань» (B38) або від 15 % надходжень у «мої» за бюджетний місяць → «📦 Планова велика покупка»;
 *   5) «чорна діра» (кава, доставка, таксі, дрібні покупки) → «🛒 Імпульс / не втримався»;
 *   6) решта → «📅 Не вистачило до зарплати».
 * Повернення (версія 0.5.26, B-44), що зменшило «з ліміту»: причина тієї покупки (reasonBack_), інакше ті самі сходинки: «чому з ліміту» сходиться. Причину покупки
 * змінили: повернення йде слідом, якщо його причину ставив скрипт (версія 1.0.1, B-72). Гроші, зняті з банки: найбільша причина бюджетного місяця (reasonTop_).
 * Причину шукаємо в списку за словом (перейменували «Здоров'я» в «🏥 Лікування й здоров'я»: теж знайдеться); такої немає: наступна сходинка.
 * Лише факти за останні 40 днів; рядок, куди скрипт уже ставив причину, вдруге не чіпаємо (ви зітерли: так і лишиться). Ваша звичка рахує лише
 * ваші причини (не ті, що поставив скрипт і ви не змінили).
 */
const REASON_BIG_SHARE = 0.15, REASON_DAYS = 40, REASON_LEARN_MIN = 3, REASON_LEARN_SHARE = 0.8, REASON_KEEP = 1500;
const REASON_WORDS = { credit: /кредит|розстроч/i, health: /здоров/i, gift: /подарун|свят/i, travel: /відпоч|подорож/i, repair: /ремонт|полом/i,
  big: /велик/i, impulse: /імпульс/i, short: /не вистачил|до зарплат/i, other: /^інше$/i };
const REASON_CATS = { health: /здоров|аптек|лік(и|ар)|медиц/i, gift: /подарун|свят/i, travel: /подорож|відпоч|туриз/i, repair: /ремонт/i };

/** Чиста функція: магазин рядка для звички (опис банку, інакше коментар до « · »), малими літерами без цифр; коротше 3 знаків: ''. */
function reasonShop_(o) {
  const k = norm_(o.bank && o.bank[0] ? o.bank[1] : String(o.d || '').split(' · ')[0]);
  return k.length >= 3 ? k : '';
}

/** Чиста функція: ключ рядка для пам'яті «скрипт уже ставив причину»: номер операції банку чи черговість запису. */
function reasonKey_(o) { return o.bank && o.bank[0] ? 'b:' + o.bank[0] : o.ord !== '' && o.ord !== null && o.ord !== undefined ? 'o:' + o.ord : ''; }

/**
 * Чиста функція: причина для рядка або ''. o: рядок readJournal_ (b, c, d, f, bank); cx: { list (причини «Довідника»), types, holes (категорія → «чорна діра»),
 * learned (магазин → причина), big (поріг суми або 0) }.
 */
function reasonFor_(o, cx) {
  const find = w => (cx.list || []).find(x => REASON_WORDS[w].test(x)) || '';
  const shop = reasonShop_(o), learned = shop && cx.learned ? cx.learned[shop] : '';
  if (learned && (cx.list || []).indexOf(learned) >= 0) return learned;
  const type = (cx.types || {})[o.c] || '';
  if ((type === T_DEBT || REASON_WORDS.credit.test(o.c)) && find('credit')) return find('credit');
  if (type === T_SAVE) return find('other');                                  // відклали з ліміту: не «не вистачило до зарплати»
  for (const k of ['health', 'gift', 'travel', 'repair']) if (REASON_CATS[k].test(o.c) && find(k)) return find(k);
  if (cx.big > 0 && Number(o.b) >= cx.big && find('big')) return find('big');
  const hole = String(o.f || (cx.holes || {})[o.c] || '');
  if (hole && !/підписк|комісі/i.test(hole) && find('impulse')) return find('impulse');
  return find('short');
}

/** Чиста функція: ваша звичка: магазин → причина (≥ 3 рази й ≥ 80 % тих рядків магазину, де причина є). auto: { ключ рядка: причина, яку ставив скрипт }. */
function reasonLearn_(rows, auto) {
  const m = {};
  rows.forEach(o => {
    const h = String(o.h || '').trim(), shop = h ? reasonShop_(o) : '';
    if (!shop) return;
    const k = reasonKey_(o);
    if (k && auto && auto[k] === h) return;                                   // поставив скрипт, ви не змінили: не ваша звичка
    const x = m[shop] || (m[shop] = { n: 0, r: {} });
    x.n++; x.r[h] = (x.r[h] || 0) + 1;
  });
  const out = {};
  Object.keys(m).forEach(s => {
    const top = Object.keys(m[s].r).sort((a, b) => m[s].r[b] - m[s].r[a])[0], k = m[s].r[top];
    if (k >= REASON_LEARN_MIN && k / m[s].n >= REASON_LEARN_SHARE) out[s] = top;
  });
  return out;
}

/** Чиста функція (версія 0.5.26, B-44): причина покупки, яку повернули рядком o: той самий магазин і категорія, до 60 днів раніше, з ліміту; або ''. */
function reasonBack_(o, rows) {
  const shopOf = x => { const s = String(x.bank && x.bank[1] || ''), m = s.match(REFUND_RE); return refundShop_(m ? s.slice(m[0].length) : s); }, shop = shopOf(o);
  if (shop.length < 2) return '';
  const buy = rows.filter(x => Number(x.w) > 0.005 && String(x.h || '').trim() && x.c === o.c && x.key && x.key <= o.key && x.key >= addDays_(o.key, -REFUND_DAYS) && shopOf(x) === shop)
    .sort((a, b) => (a.key > b.key ? -1 : a.key < b.key ? 1 : 0))[0];
  return buy ? String(buy.h).trim() : '';
}

/**
 * Чиста функція (версія 1.0.1, B-72): гроші з банки чи депозиту зменшили «з ліміту» (рядок o): причина, на яку до того дня цього бюджетного місяця пішло
 * найбільше, якщо її стільки є; інакше ''. Так у «чому з ліміту» немає від'ємного «Інше». monOf: бюджетний місяць рядка
 */
function reasonTop_(o, rows, monOf) {
  const by = {}, q = monOf(o);
  rows.forEach(x => { const h = String(x.h || '').trim(); if (x !== o && h && x.key && x.key <= o.key && monOf(x) === q) by[h] = (by[h] || 0) + (Number(x.w) || 0); });
  const top = Object.keys(by).sort((a, b) => by[b] - by[a])[0];
  return top && by[top] >= Math.abs(Number(o.w)) - 0.005 ? top : '';
}

/** Причини «з ліміту» в журнал (модуль «💳 Кредитний ліміт», «Налаштування» B37 не «ні»). → скільки поставлено */
function reasonsSync_(ss, rows) {
  const j = ss.getSheetByName(JOURNAL), d = ss.getSheetByName(DICT_SHEET), set = ss.getSheetByName(SETTINGS_SHEET);
  if (!j || !d || !modOn_('credit')) return 0;
  if (set && String(set.getRange(SET.reasonsAuto).getValue()).trim() === 'ні') return 0;
  const tz = ss.getSpreadsheetTimeZone(), today = todayKey_(ss), dp = PropertiesService.getDocumentProperties();
  rows = rows || readJournal_(ss);
  const list = d.getRange(D_REASONS_FIRST, 11, D_REASONS_LAST - D_REASONS_FIRST + 1, 1).getValues().map(r => String(r[0]).trim()).filter(Boolean);
  if (!list.length) return 0;
  const types = {}, holes = {};
  d.getRange(D_FIRST, 1, D_LAST - D_FIRST + 1, 4).getValues().forEach(r => { const c = String(r[0]).trim(); if (c) { types[c] = String(r[1] || ''); holes[c] = String(r[3] || ''); } });
  let auto = {};
  try { auto = JSON.parse(dp.getProperty('reason_auto') || '{}') || {}; } catch (e) { auto = {}; }
  const fixed = set ? Number(set.getRange(SET.bigBuy).getValue()) || 0 : 0, inc = {};
  rows.forEach(o => { const q = dateKey_(o.q, tz); if (q) inc[q] = (inc[q] || 0) + (Number(o.s) || 0); });
  const learned = reasonLearn_(rows, auto), from = addDays_(today, -REASON_DAYS), h = colNum_(JC.reason), monOf = x => dateKey_(x.q, tz);
  let n = 0;
  rows.forEach(o => {
    if (o.blank || o.e !== STATUS_FACT || !(Math.abs(Number(o.w)) > 0.005) || !o.key || o.key < from || o.key > today) return;
    const k = reasonKey_(o), h0 = String(o.h || '').trim();
    if (h0 && k && Number(o.w) < 0 && auto[k] === h0) {                      // повернення, причину якого ставив скрипт: покупці дали іншу
      const again = reasonBack_(o, rows);
      if (again && again !== h0) { j.getRange(o.row, h).setValue(again); auto[k] = again; o.h = again; n++; }
      return;
    }
    if (h0 || !k || auto[k] !== undefined) return;
    const q = dateKey_(o.q, tz), big = fixed > 0 ? fixed : Math.round((inc[q] || 0) * REASON_BIG_SHARE);
    const back = Number(o.w) < 0, r = (back && (reasonBack_(o, rows) || (types[o.c] === T_SAVE ? reasonTop_(o, rows, monOf) : ''))) || reasonFor_(back ? Object.assign({}, o, { b: Math.abs(Number(o.b) || 0) }) : o, { list: list, types: types, holes: holes, learned: learned, big: big });
    if (!r) return;
    j.getRange(o.row, h).setValue(r);
    auto[k] = r; o.h = r; n++;
  });
  if (n) {
    const keys = Object.keys(auto);
    keys.slice(0, Math.max(0, keys.length - REASON_KEEP)).forEach(x => delete auto[x]);
    dp.setProperty('reason_auto', JSON.stringify(auto));
  }
  return n;
}

/** Оновлення «Налаштувань» (версія 40): рядки B37, B38, якщо їх ще немає. */
function settingsReasonsUpgrade_(ss) {
  const sh = ss.getSheetByName(SETTINGS_SHEET);
  if (!sh || String(sh.getRange('A37').getValue()) === REASONS_AUTO_LABEL) return [];
  settingsReasons_(sh);
  return ['«' + SETTINGS_SHEET + '», B37: причина «з ліміту» ставиться сама (так / ні); B38: від якої суми «велика покупка» (0: 15 % надходжень у «мої»).'];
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
