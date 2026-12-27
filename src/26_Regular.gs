/** 26_Regular.gs: Аркуш «Регулярні»: платежі, доходи, борги, покупки частинами, розстрочки й бюджети → плани «🔁 план регулярний» у журналі. */

/*
 * Рядок на правило: назва, категорія, сума, день, як часто (щомісяця / щокварталу / щороку), з якої дати, до якої,
 * хто, увімкнено. Скрипт ставить у журнал плани до кінця наступного місяця з коментарем «[Регулярний] Назва: мм.рррр».
 * Місяць уже сплачено, якщо в журналі є:
 *   • факт чи чернетка з таким самим коментарем (ви поставили плану «✅ факт»), або
 *   • факт чи чернетка тієї ж категорії в межах ±5 днів від дати платежу чи плану і ±25 % суми (або з назвою правила в коментарі),
 *     наприклад чернетка з банку. Тоді план цього місяця прибирається, навіть якщо його дата вже минула: платіж не
 *     рахується двічі.
 * Змінили суму чи день: плани оновлюються. Вимкнули чи видалили правило: його плани зникають. Ваші рядки не чіпає.
 * Минулий план без факту лишається («⚠️ прострочено»); перенесли його на майбутню дату: лишається з вашою датою й сумою.
 * Колонка «Стан» (J) пише скрипт: наступний платіж, сплачено цього місяця, прострочено.
 * Приклади (REG_EXAMPLES): підписки, оренда, комуналка, бензин, спорт, садок, страховка, подарунки, зарплата, кредит, розстрочка,
 * частинами, борг другу й вам, заощадження, донат, бюджет, комісія за ліміт. Усі з «Увімкнено: ні», тож планів не ставлять;
 * позначка в примітці колонки A («💡 Приклад…»), підказка в «Стані». Свій платіж: новий рядок або поправте приклад і поставте «так».
 * Шапка (рядки 1–3): темні плитки в стилі Grafana, як «Charts»: 💰 собі й інвестиції (першою), 🔁 підключено,
 * 💵 лишається з доходу, 📅 цей місяць, ⏭ найближчі 30 днів (графік по днях), 💳 борги, 🛒 бюджети цього тижня, 🧾 ліміти боргів.
 * Усе формулами; службові колонки AE…AP сховані. Пояснення: примітки на заголовках (рядок 4).
 * Порядок і кольори: угорі «Заплати собі» й «Інвестиції» (і приклади), далі ваші рядки в тому ж порядку, далі приклади
 * шаблону з «ні», далі порожні. Додали свій рядок унизу: при наступному оновленні (≈ хвилина після правки) він стає над прикладами.
 *
 * Версія 30: усе в одній вкладці (аркуша «Борги» більше немає, його рядки переносить крок 30).
 *   K «Вид»: платіж · частинами (покупка частинами, комісія 0) · розстрочка (комісію за платіж пишете ви) · кредит ·
 *     позика: я винен · позика: мені винні · бюджет на місяць (сума C для категорії B іде в «Довідник», F; планів у журналі не ставить).
 *   L «Сума всього», M «Комісія за платіж», N «Назва в банку», O «Входить у ліміт», P «Закрито»: пишете ви (N і P може записати імпорт з банку).
 *   Q «Сплачено», R «Лишилось», S «Платежів лишилось», T «Графік», U «Прогрес»: пише скрипт (37_Debts.gs).
 *   Плани боргу йдуть, поки не сплачено «Суму всього»; останній платіж: залишок; план = сума (C) + комісія (M).
 *   Праворуч (W…AC) таблиця лімітів: Mono (частинами й розстрочка, кредит готівкою), «Усі мої борги» і ваші.
 */

const REG_SHEET = 'Регулярні';
const REG_HEAD = 4, REG_FIRST = 5, REG_LAST = 54;
const REG_TAG = '[Регулярний] ';
/** Бюджет на місяць тижневими планами (версія 35): «[Бюджет] Назва: тиждень з дд.мм». Імпорт з банку їх не закриває (це не платіж). */
const BUD_TAG = '[Бюджет] ';
const REG_KEEP_PROP = 'reg_set';                                  // версія 0.5.21 (B-16): що скрипт востаннє хотів для кожного плану (дата|сума), щоб не повертати ваші правки
const REG_PER = ['щомісяця', 'щокварталу', 'щороку'];
const REG_CLOSE_DAYS = 5, REG_TOL = 0.25;
const REG_COLS = ['Назва', 'Категорія', 'Сума, ₴', 'День (1–31)', 'Як часто', 'З (перший платіж)', 'До (порожньо: без кінця)', 'Хто', 'Увімкнено', 'Стан (пише скрипт)'];
/** Види рядка (K, версія 30). Порожньо: платіж. */
const RK = { pay: 'платіж', parts: 'частинами', inst: 'розстрочка', credit: 'кредит', owe: 'позика: я винен', lent: 'позика: мені винні', budget: 'бюджет на місяць' };
const REG_KINDS = [RK.pay, RK.parts, RK.inst, RK.credit, RK.owe, RK.lent, RK.budget];
const REG_DEBT_KINDS = [RK.parts, RK.inst, RK.credit, RK.owe, RK.lent];
const CAT_PARTS = 'Кредит / розстрочка';
/** Категорія за видом, якщо B порожня (скрипт її і впише). */
const REG_KIND_CAT = { [RK.parts]: CAT_PARTS, [RK.inst]: CAT_PARTS, [RK.credit]: CAT_PARTS, [RK.owe]: 'Повернення боргу', [RK.lent]: 'Мені повернули борг' };
const REG_X_COLS = ['Вид', 'Сума всього, ₴ (борг, покупка)', 'Комісія за платіж, ₴', 'Назва в банку (магазин чи отримувач)', 'Входить у ліміт', 'Закрито (дата)',
  'Сплачено, ₴ (пише скрипт)', 'Лишилось, ₴ (можна вписати з банку)', 'Платежів лишилось', 'Графік', 'Прогрес'];
const RC = { kind: 'K', total: 'L', fee: 'M', bank: 'N', lim: 'O', closed: 'P', paid: 'Q', left: 'R', count: 'S', sched: 'T', prog: 'U' };
const REG_TOTAL_NOTE = 'Для частинами, розстрочки, кредиту, позики: скільки всього треба сплатити (без комісії). Плани йдуть, поки не сплачено все; ' +
  'останній платіж: залишок. Почали облік посеред розстрочки: впишіть залишок з банку в R «Лишилось» (звірка) або «З» (F): дата наступного платежу, тут: скільки ще лишилось.';
const REG_LEFT_NOTE = 'Лишилось (пише скрипт): сума всього мінус сплачене. Не сходиться з банком? Впишіть сюди «Залишилось сплатити» з застосунку банку: це звірка ' +
  '(🏦 у «Стані» й примітці клітинки). Далі скрипт віднімає лише нові платежі цього боргу; ваш «☑ план виконано» після звірки лише закриває місяць. ' +
  '«Сплачено» = сума всього мінус лишилось. Стерли клітинку: знову розрахунок з журналу. Перейменували рядок: звірку вписати ще раз.';
/** Версія 0.5.28 (B-38): примітка заголовка «Назва в банку» (N): і про «усі платежі категорії» (REG_ANY нижче у файлі). */
const REG_BANK_NOTE = 'Магазин з опису Mono («Платіж TECHNOMIX - monomarket» чи «Платіж TECHNOMIX» → TECHNOMIX): за ним імпорт з банку знаходить рядок. ' +
  'Нова покупка частинами з Mono додає рядок сама з першого платежу. Звичайний платіж: отримувач, як його називає банк (скрипт вивчає сам, коли отримувач ' +
  'один на один план). «усі платежі категорії»: план не одного отримувача, а всієї категорії (комуналка: газ, світло, вода окремими платежами): ' +
  'платежі категорії складаються, разом від 75 % плану місяць сплачено, менше: план на залишок. Діє, коли правило в категорії одне; скрипт ставить це сам, ' +
  'коли бачить в один день платежі категорії різним отримувачам.';
const REG_IN_N = 16, REG_N = REG_COLS.length + REG_X_COLS.length;   // ваші колонки A…P (J пише скрипт); усі A…U
/** Таблиця лімітів праворуч (W…AC, рядки 5…14): рядки 5–6 Mono, 7 «Усі мої борги», 8…14 ваші. */
const RL = { name: 'W', max: 'X', avail: 'Y', used: 'Z', free: 'AA', state: 'AB', ok: 'AC' };
const REG_LIM_FIRST = 5, REG_LIM_LAST = 14;
const REG_LIM_PARTS = 'Mono: частинами й розстрочка', REG_LIM_CASH = 'Mono: кредит готівкою', REG_LIM_ALL = 'Усі мої борги';
const REG_LIM_START = [REG_LIM_PARTS, REG_LIM_CASH, REG_LIM_ALL];
const REG_LIM_COLS = ['🧾 Ліміт (назва)', 'Не більше, ₴ (загальний ліміт)', 'Доступно в Mono зараз, ₴', 'Зайнято, ₴', 'Вільно, ₴', 'Стан', 'Підтвердити (так)'];
const REG_EX_MARK = '💡 Приклад';
const REG_HINT = 'Нижче приклади з «Увімкнено: ні»: вони нічого не планують. Свій платіж: новий рядок або поправте приклад (сума, день) і поставте «так». ' +
  'Непотрібні приклади можна видалити.';
/**
 * [назва, категорія, сума, день, як часто, місяць «З» від поточного (для щокварталу й щороку), місяців до «До» (0: без кінця), підказка,
 *  вид, сума всього, комісія за платіж].
 */
const REG_EXAMPLES = [
  ['Netflix', 'Підписки', 350, 12, 'щомісяця', 0, 0, 'підписка: банк спише, факт закриє план сам'],
  ['YouTube Premium', 'Підписки', 150, 3, 'щомісяця', 0, 0, 'кожна підписка окремим рядком: видно, скільки всі разом'],
  ['Хмара для фото', 'Підписки', 100, 20, 'щомісяця', 0, 0, 'дрібні підписки теж: за рік набігає'],
  ['Мобільний і домашній інтернет', 'Інтернет і зв\'язок', 500, 7, 'щомісяця', 0, 0, ''],
  ['Оренда квартири', 'Оренда житла', 15000, 1, 'щомісяця', 0, 0, 'велика сума: прогноз у «Днях» покаже, чи вистачить до зарплати'],
  ['Комуналка', 'Комуналка', 2500, 20, 'щомісяця', 0, 0, 'сума щоразу інша: ставте середню, факт ±25 % закриє план; кілька платежів (газ, світло, вода) складаються'],
  ['Бензин', 'Пальне', 2700, 1, 'щомісяця', 0, 0, 'кілька заправок на місяць: краще вид «бюджет на місяць»; тут: якщо раз на місяць'],
  ['Спортзал', 'Спорт', 900, 5, 'щомісяця', 0, 0, ''],
  ['Садок або гурток', 'Діти', 2000, 10, 'щомісяця', 0, 0, 'у сім\'ї: колонка «Хто» (чий це платіж)'],
  ['Басейн на 3 місяці', 'Спорт', 2400, 1, 'щокварталу', 0, 0, 'щокварталу: рахується від місяця в колонці «З»'],
  ['Страховка авто', 'Транспорт', 2500, 15, 'щороку', 2, 0, 'щороку: місяць платежу береться з колонки «З»'],
  ['День народження мами', 'Подарунки', 2000, 10, 'щороку', 4, 0, 'великі річні витрати не застануть зненацька'],
  ['Зарплата', 'Зарплата', 40000, 25, 'щомісяця', 0, 0, 'надходження теж: план доходу з\'явиться в «Днях» і прогнозі'],
  ['Кредит у банку', CAT_PARTS, 2500, 15, 'щомісяця', 0, 0, 'кредит: «Сума всього» (L) скільки ще винні, відсотки за платіж у «Комісії» (M); плани до останнього платежу',
    RK.credit, 30000, ''],
  ['Розстрочка за телефон', CAT_PARTS, 1200, 3, 'щомісяця', 0, 0, 'розстрочка: комісію за платіж (M) пишете ви з застосунку банку; план = сума + комісія', RK.inst, 12000, 120],
  ['Навушники частинами', CAT_PARTS, 1250, 12, 'щомісяця', 0, 0, 'покупка частинами: комісія 0 (пише скрипт); з Mono такий рядок з\'являється сам з першого платежу, впишіть лише «Суму всього» (L)',
    RK.parts, 5000, 0],
  ['Повертаю борг другу', 'Повернення боргу', 1000, 10, 'щомісяця', 0, 0, 'позика: «Сума всього» (L), і плани закінчаться, коли повернете все', RK.owe, 5000, ''],
  ['Мені повертають борг', 'Мені повернули борг', 1000, 20, 'щомісяця', 0, 0, 'вам винні: це надходження', RK.lent, 4000, ''],
  ['Відкладаю на заощадження', 'Заощадження', 3000, 26, 'щомісяця', 0, 0, 'відкладати після зарплати: переказ на банку чи депозит'],
  ['Заплати собі', CAT_SELF, 4000, 25, 'щомісяця', 0, 0, 'першим ділом у день зарплати: собі, решта на життя (шапка покаже % доходу)'],
  ['Інвестиції', CAT_INVEST, 2000, 26, 'щомісяця', 0, 0, 'ОВДП, фонд чи інше: окремо від заощаджень'],
  ['Щомісячний донат', 'Благодійність', 500, 1, 'щомісяця', 0, 0, ''],
  ['Продукти на місяць', 'Продукти', 7000, 1, 'щомісяця', 0, 0, 'бюджет: сума на місяць для категорії (іде в «Довідник», F); шапка покаже цей тиждень', RK.budget, '', ''],
  ['Комісія за кредитний ліміт', 'Комісії й відсотки банку', 350, 31, 'щомісяця', 0, 0,
    'лишився борг за лімітом після пільгового періоду: впишіть комісію з застосунку банку й день строку; погасили: «ні»'],
];
/** Приклади версії 30 для таблиць, де приклади вже додавали. */
const REG_EXAMPLES_V30 = ['Навушники частинами', 'Продукти на місяць', 'Комісія за кредитний ліміт'];

function buildRegular_(ss) {
  const sh = ensureSize_(sheetOf_(ss, REG_SHEET), REG_LAST + 3, colNum_(RH.last));
  sh.getRange(REG_HEAD, 1, 1, REG_COLS.length).setValues([REG_COLS]).setFontWeight('bold').setWrap(true)
    .setBackground(HDR_HEAD_BG).setFontColor(HDR_HEAD_FG).setHorizontalAlignment('center').setVerticalAlignment('middle');
  const rng = c => sh.getRange(c + REG_FIRST + ':' + c + REG_LAST), V = () => SpreadsheetApp.newDataValidation();
  const dict = ss.getSheetByName(DICT_SHEET), set = ss.getSheetByName(SETTINGS_SHEET);
  if (dict) rng('B').setDataValidation(V().requireValueInRange(dict.getRange('A' + D_FIRST + ':A' + D_LAST)).setAllowInvalid(true).build());
  rng('D').setDataValidation(V().requireNumberBetween(1, 31).setAllowInvalid(false).build());
  rng('E').setDataValidation(V().requireValueInList(REG_PER).setAllowInvalid(false).build());
  if (set) rng('H').setDataValidation(V().requireValueInRange(set.getRange('B' + SET_MEMBERS_FIRST + ':B' + SET_SHARED_ROW)).setAllowInvalid(true).build());
  rng('I').setDataValidation(V().requireValueInList(['так', 'ні']).setAllowInvalid(false).build());
  rng('C').setNumberFormat('#,##0.00');
  sh.getRange('F' + REG_FIRST + ':G' + REG_LAST).setNumberFormat('dd.mm.yyyy');
  rng('J').setFontColor('#5f6368');
  sh.setFrozenRows(REG_HEAD);
  sh.setColumnWidth(1, 180); sh.setColumnWidth(2, 160); sh.setColumnWidth(10, 320);
  regColumns_(ss, sh);
  regExamplesAdd_(ss);
  regHeader_(ss);
  try { regColors_(ss, true); } catch (e) { /* кольори наведе наступне оновлення планів */ }
  return sh;
}

/** Нова будова (версія 30): K «Вид», службові AE…AP? */
function regIsX_(sh) {
  if (REG_SHAPE_) return REG_SHAPE_.x;
  return !!sh && sh.getMaxColumns() >= REG_N && String(sh.getRange(REG_HEAD, 11).getValue()) === REG_X_COLS[0];
}
/** Версія 0.5.22 (фаза 2 оптимізації): під час однієї синхронізації планів будова «Регулярних» не міняється, тож шапку читаємо раз, а не 15. */
let REG_SHAPE_ = null;
/*
 * V «↔ Можна переносити» (версія 35): «так» / «ні»; порожньо: сам (так: позика «я винен» чи платіж «Повернення боргу», заощадження,
 * розваги й подарунки, благодійність; ні: кредити, частинами, розстрочки, бюджети й решта). Такі плани «Прогноз» пропонує перенести на наступну зарплату,
 * коли період закінчується в мінусі. AQ…AR (сховані): порада скрипта (коментар плану → «↔ можна на дд.мм»), AQ2: коротко для шапки.
 */
const REG_FLEX = { col: 'V', head: '↔ Можна переносити', yes: 'так', no: 'ні' };
const REG_FLEX_GROUPS = ['🎉 Розваги й подарунки', '🤝 Благодійність'];
const REG_ADV = { key: 'AQ', to: 'AR' }, REG_ADV_ROW = 2;
function regHasFlex_(sh) {
  if (REG_SHAPE_ && REG_SHAPE_.flex !== undefined) return REG_SHAPE_.flex;
  return regIsX_(sh) && sh.getMaxColumns() >= colNum_(REG_FLEX.col) && String(sh.getRange(REG_HEAD, colNum_(REG_FLEX.col)).getValue()) === REG_FLEX.head;
}
/** Скільки колонок рядка переносити й фарбувати: нова будова A…U (з версії 35 A…V), стара A…J. */
function regWidth_(sh) { return regIsX_(sh) ? (regHasFlex_(sh) ? REG_N + 1 : REG_N) : REG_COLS.length; }

/** Колонка V «↔ Можна переносити» і сховані AQ…AR для порад (версія 35). Ваші «так» / «ні» не чіпає. */
function regFlexColumn_(sh) {
  ensureSize_(sh, REG_LAST + 3, colNum_(REG_ADV.to));
  const c = colNum_(REG_FLEX.col);
  sh.getRange(REG_HEAD, c).setValue(REG_FLEX.head).setFontWeight('bold').setWrap(true).setBackground(HDR_HEAD_BG).setFontColor(HDR_HEAD_FG)
    .setHorizontalAlignment('center').setVerticalAlignment('middle')
    .setNote('«так»: план можна пересунути на наступну зарплату, «ні»: дата тверда. Порожньо: таблиця вирішує сама (так: позика «я винен» чи «Повернення боргу», ' +
      'заощадження, розваги й подарунки, благодійність; ні: кредити, частинами, розстрочки, бюджети, решта). Коли період «моїх» закінчується ' +
      'в мінусі, «Прогноз» журналу пише на таких планах «↔ можна на дд.мм», а шапка: що саме перенести.');
  sh.getRange(REG_FIRST, c, REG_LAST - REG_FIRST + 1, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList([REG_FLEX.yes, REG_FLEX.no])
    .setAllowInvalid(false).build()).setHorizontalAlignment('center');
  try { sh.setColumnWidth(c, 110); } catch (e) { /* ширина не критична */ }
  sh.getRange(REG_HEAD, colNum_(REG_ADV.key), 1, 2).setValues([['Порада: план (коментар)', 'куди перенести']]);
  sh.hideColumns(colNum_(REG_ADV.key), 2);
  return sh;
}

/** Колонки K…U (заголовки, списки, формати, примітки), таблиця лімітів W…AC і під нею «💰 Накопичення» (версія 0.5.21). Ваші значення не чіпає. */
function regColumns_(ss, sh) {
  sh = sh || ss.getSheetByName(REG_SHEET);
  ensureSize_(sh, REG_LAST + 3, colNum_(RH.last));
  sh.getRange(REG_HEAD, 11, 1, REG_X_COLS.length).setValues([REG_X_COLS]).setFontWeight('bold').setWrap(true)
    .setBackground(HDR_HEAD_BG).setFontColor(HDR_HEAD_FG).setHorizontalAlignment('center').setVerticalAlignment('middle');
  const rng = c => sh.getRange(c + REG_FIRST + ':' + c + REG_LAST), V = () => SpreadsheetApp.newDataValidation();
  rng(RC.kind).setDataValidation(V().requireValueInList(REG_KINDS).setAllowInvalid(false).build());
  rng(RC.lim).setDataValidation(V().requireValueInRange(sh.getRange(RL.name + REG_LIM_FIRST + ':' + RL.name + REG_LIM_LAST)).setAllowInvalid(true).build());
  sh.getRange(RC.total + REG_FIRST + ':' + RC.fee + REG_LAST).setNumberFormat('#,##0.00');
  rng(RC.closed).setNumberFormat('dd.mm.yyyy');
  sh.getRange(RC.paid + REG_FIRST + ':' + RC.left + REG_LAST).setNumberFormat('#,##0');
  rng(RC.count).setNumberFormat('0');
  [[RC.kind, 'Вид: «' + RK.pay + '» (порожньо: так само), «' + RK.parts + '» (покупка частинами: комісія 0, пише скрипт), «' + RK.inst +
    '» (комісію за платіж пишете ви в M), «' + RK.credit + '», «' + RK.owe + '», «' + RK.lent + '» (надходження), «' + RK.budget +
    '» (сума C на місяць для категорії B: іде в «' + DICT_SHEET + '», F; планів у журналі не ставить, шапка показує цей тиждень).'],
   [RC.total, REG_TOTAL_NOTE],
   [RC.fee, 'Комісія чи відсотки за кожен платіж, ₴ (розстрочка, кредит: з застосунку банку). План = сума (C) + комісія. Частинами: 0 (пише скрипт).'],
   [RC.bank, REG_BANK_NOTE],
   [RC.lim, 'Назва ліміту з таблиці праворуч (колонка W). Порожньо: частинами й розстрочка входять у «' + REG_LIM_PARTS + '», решта нікуди. ' +
    '«' + REG_LIM_ALL + '» рахує всі борги сам. Інше слово (наприклад «ні»): нікуди.'],
   [RC.closed, 'Дата повного погашення: далі планів немає. Пише імпорт з «Повне погашення …» або ви.'],
   [RC.paid, 'Пише скрипт: сплачено (факти журналу з коментарем «' + REG_TAG + 'Назва: мм.рррр» або тієї ж категорії ±5 днів і ±25 % суми), ' +
    'лишилось (сума всього мінус сплачене без комісій), платежів лишилось, графік до останнього платежу, прогрес.'],
   [RC.left, REG_LEFT_NOTE]]
    .forEach(x => sh.getRange(REG_HEAD, colNum_(x[0])).setNote(x[1]));
  [[RC.kind, 130], [RC.total, 110], [RC.fee, 90], [RC.bank, 130], [RC.lim, 150], [RC.closed, 95], [RC.paid, 90], [RC.left, 90], [RC.count, 80], [RC.sched, 240], [RC.prog, 150]]
    .forEach(x => { try { sh.setColumnWidth(colNum_(x[0]), x[1]); } catch (e) { /* ширина не критична */ } });
  try { sh.showColumns(11, colNum_(RL.ok) - 10); } catch (e) { /* стара будова ховала N…U */ }
  regLimitsBuild_(sh);
  savingsBuild_(sh);
  regFlexColumn_(sh);
  return sh;
}

/**
 * Приклади на «Регулярних» один раз (властивість reg_ex): у перші вільні рядки, «Увімкнено: ні», примітка «💡 Приклад…».
 * Категорії лише ті, що є в «Довіднику». Місця на всі немає: не додає. → скільки додано.
 */
function regExamplesAdd_(ss) {
  const sh = ss.getSheetByName(REG_SHEET), dp = PropertiesService.getDocumentProperties();
  if (!sh || dp.getProperty('reg_ex')) return 0;
  const dict = ss.getSheetByName(DICT_SHEET), cats = new Set(dict ? dict.getRange(D_FIRST, 1, D_LAST - D_FIRST + 1, 1).getValues().map(r => String(r[0]).trim()) : []);
  const ex = REG_EXAMPLES.filter(x => cats.has(x[1])), n = REG_LAST - REG_FIRST + 1;
  const v = sh.getRange(REG_FIRST, 1, n, 1).getValues(), free = [];
  v.forEach((r, i) => { if (String(r[0]).trim() === '') free.push(i); });
  if (!ex.length || free.length < ex.length) return 0;
  const tz = ss.getSpreadsheetTimeZone(), ym0 = todayKey_(ss).slice(0, 7), x30 = regIsX_(sh);
  const ymAdd = k => { const t = Number(ym0.slice(0, 4)) * 12 + Number(ym0.slice(5, 7)) - 1 + k; return Math.floor(t / 12) + '-' + pad2_(t % 12 + 1); };
  const at = (k, day) => { const ym = ymAdd(k); return Utilities.parseDate(ym + '-' + pad2_(Math.min(day, Number(lastDayOf_(ym).slice(8)))), tz, 'yyyy-MM-dd'); };
  ex.forEach((x, j) => {
    const i = free[j], per = x[4], from = per === REG_PER[0] && !x[6] ? '' : at(x[5], x[3]), to = x[6] ? at(x[5] + x[6], x[3]) : '';
    sh.getRange(REG_FIRST + i, 1, 1, 9).setValues([[x[0], x[1], x[2], x[3], per, from, to, '', MOD_NO]]);
    if (x30 && x[8]) sh.getRange(REG_FIRST + i, 11, 1, 3).setValues([[x[8], x[9] === undefined ? '' : x[9], x[10] === undefined ? '' : x[10]]]);
    sh.getRange(REG_FIRST + i, 1).setNote(REG_EX_MARK + ' шаблону' + (x[7] ? ': ' + x[7] : '') + '. Свій: поправте й поставте «так».');
  });
  dp.setProperties({ reg_ex: '1', reg_ex3: '1' });
  if (ss.getSheetByName(JOURNAL)) regPlansSync_(ss);                // «Стан»: підказки прикладів
  return ex.length;
}

/** Нові приклади для таблиць, де приклади вже додавали (версія 18): «Заплати собі» й «Інвестиції», якщо таких рядків ще немає. → додано */
function regExamplesMore_(ss) {
  const sh = ss.getSheetByName(REG_SHEET), dp = PropertiesService.getDocumentProperties();
  if (!sh || dp.getProperty('reg_ex2')) return 0;
  const dict = ss.getSheetByName(DICT_SHEET), cats = new Set(dict ? dict.getRange(D_FIRST, 1, D_LAST - D_FIRST + 1, 1).getValues().map(r => String(r[0]).trim()) : []);
  const v = sh.getRange(REG_FIRST, 1, REG_LAST - REG_FIRST + 1, 2).getValues(), names = v.map(r => String(r[0]).trim()), used = v.map(r => String(r[1]).trim());
  const add = REG_EXAMPLES.filter(x => (x[1] === CAT_SELF || x[1] === CAT_INVEST) && cats.has(x[1]) && names.indexOf(x[0]) < 0 && used.indexOf(x[1]) < 0);
  let n = 0;
  add.forEach(x => {
    const i = names.findIndex(s => !s);
    if (i < 0) return;
    sh.getRange(REG_FIRST + i, 1, 1, 9).setValues([[x[0], x[1], x[2], x[3], x[4], '', '', '', MOD_NO]]);
    sh.getRange(REG_FIRST + i, 1).setNote(REG_EX_MARK + ' шаблону: ' + x[7] + '. Свій: поправте й поставте «так».');
    names[i] = x[0]; n++;
  });
  dp.setProperty('reg_ex2', '1');
  if (n && ss.getSheetByName(JOURNAL)) regPlansSync_(ss);
  return n;
}

/**
 * Версія 30: прикладам, яких ви не чіпали («ні», примітка «💡 Приклад»), вид і суму всього (кредит, розстрочка, борги);
 * нові приклади (частинами, бюджет, комісія за ліміт), якщо є вільні рядки. → { kinds, added }
 */
function regExamples30_(ss) {
  const sh = ss.getSheetByName(REG_SHEET), dp = PropertiesService.getDocumentProperties(), out = { kinds: 0, added: 0 };
  if (!sh || !regIsX_(sh) || dp.getProperty('reg_ex3')) return out;
  const n = REG_LAST - REG_FIRST + 1, v = sh.getRange(REG_FIRST, 1, n, REG_IN_N).getValues(), notes = sh.getRange(REG_FIRST, 1, n, 1).getNotes();
  const dict = ss.getSheetByName(DICT_SHEET), cats = new Set(dict ? dict.getRange(D_FIRST, 1, D_LAST - D_FIRST + 1, 1).getValues().map(r => String(r[0]).trim()) : []);
  v.forEach((r, i) => {
    const x = REG_EXAMPLES.find(e => e[0] === String(r[0]).trim() && e[8]);
    if (!x || String(notes[i][0] || '').indexOf(REG_EX_MARK) !== 0 || String(r[8]).trim() !== MOD_NO || String(r[10]).trim()) return;
    const amt = Number(r[2]) || x[2], total = x[8] === RK.budget ? '' : amt === x[2] ? x[9] : amt * (x[8] === RK.parts ? 4 : x[8] === RK.credit ? 12 : 10);
    sh.getRange(REG_FIRST + i, 11, 1, 3).setValues([[x[8], total, x[8] === RK.parts ? 0 : x[10] === undefined ? '' : x[10]]]);
    sh.getRange(REG_FIRST + i, 1).setNote(REG_EX_MARK + ' шаблону: ' + x[7] + '. Свій: поправте й поставте «так».');
    out.kinds++;
  });
  const names = v.map(r => String(r[0]).trim());
  REG_EXAMPLES.filter(x => REG_EXAMPLES_V30.indexOf(x[0]) >= 0 && cats.has(x[1]) && names.indexOf(x[0]) < 0).forEach(x => {
    const i = names.findIndex((s, k) => !s && !v[k].some(c => c !== '' && c !== null));
    if (i < 0) return;
    sh.getRange(REG_FIRST + i, 1, 1, 9).setValues([[x[0], x[1], x[2], x[3], x[4], '', '', '', MOD_NO]]);
    if (x[8]) sh.getRange(REG_FIRST + i, 11, 1, 3).setValues([[x[8], x[9] === undefined ? '' : x[9], x[10] === undefined ? '' : x[10]]]);
    sh.getRange(REG_FIRST + i, 1).setNote(REG_EX_MARK + ' шаблону: ' + x[7] + '. Свій: поправте й поставте «так».');
    names[i] = x[0]; v[i] = [x[0]]; out.added++;
  });
  dp.setProperty('reg_ex3', '1');
  return out;
}

/* ---------- шапка: плитки в стилі Grafana (рядки 1–3) ---------- */

/** Службові колонки (сховані): на місяць, тип, колір, борг на місяць, бюджет, тиждень, місяць, дні, підсумки, параметри графіків. */
const RH = { per: 'AE', type: 'AF', key: 'AG', debt: 'AH', bud: 'AI', wk: 'AJ', mo: 'AK', days: 'AL', lab: 'AM', val: 'AN', opt: 'AO', last: 'AP' };
/** До версії 30: службові N…U (крок 30 їх прибирає, там тепер колонки боргу). */
const RH_OLD = { per: 'N', type: 'O', key: 'P', days: 'Q', lab: 'R', val: 'S', opt: 'T', last: 'U' };
const RH_DAYS = 30, RH_TILES = 8, REG_TOP_LAST = 'P';
const REG_NOTE_A = 'Кожен рядок стає планом «🔁 план регулярний» у журналі до кінця наступного місяця. Прийшов факт тієї ж категорії ' +
  '(±5 днів, ±25 % суми), наприклад з банку: план місяця закривається сам. Щокварталу й щороку: від місяця з колонки «З». ' +
  'Борги, частинами, розстрочки й бюджети: колонка K «Вид» і далі. ' + REG_HINT;
/** Підсумки шапки (AN1…AN37): [рядок, підпис, формула]. Колонки: AE на місяць, AF тип, AH борг на місяць, AI бюджет, AJ тиждень, AK місяць. */
function regHeaderVals_() {
  const R = c => '$' + c + '$' + REG_FIRST + ':$' + c + '$' + REG_LAST, N = R(RH.per), O = R(RH.type), JR = J_RANGE;
  const L = c => '$' + c + '$' + REG_LIM_FIRST + ':$' + c + '$' + REG_LIM_LAST;
  const m0 = '(EOMONTH(TODAY(),-1)+1)', m1 = 'EOMONTH(TODAY(),0)', tag = '"' + REG_TAG + '*"', S = k => '$' + RH.val + '$' + k;
  const lent = 'SUMIFS(' + R(RC.left) + ',' + R(RC.kind) + ',"' + RK.lent + '")';
  // версія 37: плитки платежів (цей місяць, найближчий, 30 днів) без надходжень: зарплата не платіж
  const outJ = JR(JC.type) + ',"<>' + T_IN + '"', outR = O + ',"<>' + T_IN + '"';
  return [
    [1, 'доходи на місяць', '=SUMIFS(' + N + ',' + O + ',"' + T_IN + '")'],
    [2, 'собі й заощадження', '=SUMIFS(' + N + ',' + R('B') + ',"' + CAT_SELF + '")+SUMIFS(' + N + ',' + R('B') + ',"Заощадження")'],
    [3, 'інвестиції', '=SUMIFS(' + N + ',' + R('B') + ',"' + CAT_INVEST + '")'],
    [4, 'собі й інвестиції', '=' + S(2) + '+' + S(3)],
    [5, 'регулярні витрати', '=SUM(' + N + ')-' + S(1) + '-' + S(4) + '-' + S(6)],
    [6, 'платежі боргів на місяць', '=SUM(' + R(RH.debt) + ')'],
    [7, 'обов\'язкові (витрати + борги)', '=' + S(5) + '+' + S(6)],
    [8, 'лишається', '=' + S(1) + '-' + S(7) + '-' + S(4) + '-' + S(25)],
    [9, 'частка обов\'язкових', '=IF(' + S(1) + '>0,' + S(7) + '/' + S(1) + ',0)'],
    [10, 'увімкнено', '=COUNTIFS(' + R('A') + ',"<>",' + R('I') + ',"так")'],
    [11, 'з них витрат', '=COUNTIFS(' + R('A') + ',"<>",' + R('I') + ',"так",' + O + ',"<>' + T_IN + '")'],
    [12, 'з них доходів', '=' + S(10) + '-' + S(11)],
    [13, 'прикладів', '=COUNTIF(' + R('J') + ',"💡*")'],
    [14, 'сплачено цього місяця', '=COUNTIFS(' + R('J') + ',"*✓ цього місяця*",' + outR + ')'],
    [15, 'ще планів цього місяця', '=COUNTIFS(' + JR(JC.note) + ',' + tag + ',' + JR(JC.state) + ',1,' + JR(JC.date) + ',">="&' + m0 + ',' + JR(JC.date) + ',"<="&' + m1 + ',' + outJ + ')'],
    [16, 'ще сума цього місяця', '=SUMIFS(' + JR(JC.plan) + ',' + JR(JC.note) + ',' + tag + ',' + JR(JC.date) + ',">="&' + m0 + ',' + JR(JC.date) + ',"<="&' + m1 + ',' + outJ + ')'],
    [17, 'прострочено', '=COUNTIFS(' + R('J') + ',"*прострочено*",' + outR + ')'],
    [18, 'найближча дата', '=MINIFS(' + JR(JC.date) + ',' + JR(JC.note) + ',' + tag + ',' + JR(JC.state) + ',1,' + JR(JC.date) + ',">="&TODAY(),' + outJ + ')'],
    [19, 'найближчий: коментар', '=IF(' + S(18) + '=0,"",IFERROR(INDEX(FILTER(' + JR(JC.note) + ',' + JR(JC.date) + '=' + S(18) + ',' + JR(JC.state) + '=1,LEFT(' + JR(JC.note) + ',' + REG_TAG.length + ')="' + REG_TAG + '",' +
      JR(JC.type) + '<>"' + T_IN + '"),1),""))'],
    [20, 'найближчий: назва', '=IFERROR(MID(' + S(19) + ',' + (REG_TAG.length + 1) + ',FIND(":",' + S(19) + ')-' + (REG_TAG.length + 1) + '),"")'],
    [21, 'найближчий: сума', '=IF(' + S(18) + '=0,0,SUMIFS(' + JR(JC.plan) + ',' + JR(JC.note) + ',' + tag + ',' + JR(JC.date) + ',' + S(18) + ',' + outJ + '))'],
    [22, '30 днів: сума', '=SUM($' + RH.days + '$' + REG_FIRST + ':$' + RH.days + '$' + (REG_FIRST + RH_DAYS - 1) + ')'],
    [23, 'залишок боргів (я винен)', '=SUM(' + R(RC.left) + ')-' + lent],
    [24, 'ліміт частинами: вільно', '=IF($' + RL.max + '$' + REG_LIM_FIRST + '="","",$' + RL.free + '$' + REG_LIM_FIRST + ')'],
    [25, 'бюджети на місяць', '=SUM(' + R(RH.bud) + ')'],
    [26, 'смужка: обов\'язкові', '=' + S(7)],
    [27, 'смужка: решта доходу', '=MAX(0,' + S(1) + '-' + S(7) + ')'],
    [28, 'тиждень: витрачено з бюджетів', '=SUM(' + R(RH.wk) + ')'],
    [29, 'тиждень: лишилось', '=MAX(0,' + S(30) + '-' + S(28) + ')'],
    [30, 'тиждень: норма', '=' + S(25) + '*7/DAY(EOMONTH(TODAY(),0))'],
    [31, 'місяць: витрачено з бюджетів', '=SUM(' + R(RH.mo) + ')'],
    [32, 'місяць: лишилось з бюджетів', '=' + S(25) + '-' + S(31)],
    [33, 'понеділок цього тижня', '=TODAY()-WEEKDAY(TODAY(),2)+1'],
    [34, 'лімітів вписано', '=COUNTIF(' + L(RL.max) + ',">0")'],
    [35, 'лімітів понад', '=COUNTIF(' + L(RL.state) + ',"⛔*")'],
    [36, 'лімітів близько', '=COUNTIF(' + L(RL.state) + ',"⚠ *")'],
    [37, 'мені винні', '=' + lent],
  ];
}

/** Службові формули рядка r: на місяць, тип, борг на місяць (я винен), бюджет, витрачено з бюджету цього тижня й місяця (з версії 0.5.21 з чернетками). */
function regRowF_(r) {
  const A = '$A' + r, C = 'N($C' + r + ')', M = 'N($' + RC.fee + r + ')', K = '$' + RC.kind + r, P = '$' + RC.closed + r, R = '$' + RC.left + r;
  const off = 'OR(' + A + '="",$I' + r + '<>"так",' + C + '<=0,AND($G' + r + '<>"",N($G' + r + ')<TODAY()),' + P + '<>"",AND(' + R + '<>"",N(' + R + ')<=0))';
  const J = c => J_RANGE(c), mon = '(TODAY()-WEEKDAY(TODAY(),2)+1)', bud = '$' + RH.bud + r;
  // витрачено з бюджету: факти й (версія 0.5.21, B-21) чернетки з банку, як «Стан» бюджету й шапка журналу
  const base = (a, b) => J(JC.cat) + ',$B' + r + ',' + J(JC.date) + ',">="&' + a + ',' + J(JC.date) + ',"<="&' + b;
  const spent = (a, b) => 'SUMIFS(' + J(JC.fact) + ',' + base(a, b) + ')+SUMIFS(' + J(JC.sum) + ',' + base(a, b) + ',' + J(JC.status) + ',"' + STATUS_DRAFT + '")';
  return {
    per: '=IF(OR(' + off + ',' + K + '="' + RK.budget + '"),0,(' + C + '+' + M + ')*IF($E' + r + '="' + REG_PER[1] + '",1/3,IF($E' + r + '="' + REG_PER[2] + '",1/12,1)))',
    type: '=IF($B' + r + '="","",IFERROR(VLOOKUP($B' + r + ',\'' + DICT_SHEET + '\'!$A$' + D_FIRST + ':$B$' + D_LAST + ',2,FALSE),""))',
    debt: '=IF(OR(' + off + ',' + K + '="",' + K + '="' + RK.pay + '",' + K + '="' + RK.budget + '",' + K + '="' + RK.lent + '"),0,' + C + '+' + M + ')',
    bud: '=IF(OR(' + A + '="",$I' + r + '<>"так",' + K + '<>"' + RK.budget + '",AND($G' + r + '<>"",N($G' + r + ')<TODAY())),0,' + C + ')',
    wk: '=IF(N(' + bud + ')=0,0,' + spent(mon, 'TODAY()') + ')',
    mo: '=IF(N(' + bud + ')=0,0,' + spent('(EOMONTH(TODAY(),-1)+1)', 'EOMONTH(TODAY(),0)') + ')',
  };
}

/** Версія 48 (B-21): службові AJ, AK («витрачено з бюджету» тижня й місяця) нинішніми формулами, з чернетками. → чи переписано */
function regBudSpentFix_(ss) {
  const sh = ss.getSheetByName(REG_SHEET);
  if (!sh || !regIsX_(sh) || sh.getMaxColumns() < colNum_(RH.mo)) return false;
  const rows = [];
  for (let r = REG_FIRST; r <= REG_LAST; r++) { const f = regRowF_(r); rows.push([f.wk, f.mo]); }
  setF_(sh.getRange(REG_FIRST, colNum_(RH.wk), rows.length, 2), rows);
  return true;
}

/** Версія 48: службові AJ, AK «Регулярних» уже з чернетками (чи «Регулярних» нової будови немає)? */
function regBudSpentOk_(ss) {
  const sh = ss.getSheetByName(REG_SHEET);
  return !sh || !regIsX_(sh) || sh.getMaxColumns() < colNum_(RH.mo) || String(sh.getRange(REG_FIRST, colNum_(RH.wk)).getFormula()).indexOf(STATUS_DRAFT) >= 0;
}

/** Шапка «Регулярних»: рядки 1–3 (A…P, вісім плиток), службові AE…AP. Ваші рядки з 5-го не чіпає. */
function regHeader_(ss) {
  const sh = ss.getSheetByName(REG_SHEET);
  if (!sh) return false;
  const last = colNum_(RH.last), topN = colNum_(REG_TOP_LAST);
  ensureSize_(sh, REG_LAST, last);
  const top = sh.getRange(1, 1, 3, topN);
  top.breakApart();
  top.setValues([0, 1, 2].map(() => Array(topN).fill('')));
  [1, 2, 3].forEach(r => sh.getRange(r, 1).setNote(''));
  top.setBackground(DK.bg).setFontColor(DK.text).setFontWeight('normal').setFontSize(10).setWrap(false).setVerticalAlignment('middle').setHorizontalAlignment('left');
  // службові: формули рядків, 30 днів, підсумки, параметри графіків
  const cols = ['per', 'type', 'debt', 'bud', 'wk', 'mo'], F = {}, days = [];
  cols.forEach(k => { F[k] = []; });
  for (let r = REG_FIRST; r <= REG_LAST; r++) { const f = regRowF_(r); cols.forEach(k => F[k].push([f[k]])); }
  for (let k = 0; k < RH_DAYS; k++) {
    const day = 'TODAY()+' + k;
    const out = ',' + J_RANGE(JC.type) + ',"<>' + T_IN + '"';                    // версія 37: платежі без надходжень
    days.push(['=SUMIFS(' + J_RANGE(JC.plan) + ',' + J_RANGE(JC.note) + ',"' + REG_TAG + '*",' + J_RANGE(JC.date) + ',' + day + out + ')+SUMIFS(' + J_RANGE(JC.plan) + ',' +
      J_RANGE(JC.note) + ',"' + DEBT_TAG + '*",' + J_RANGE(JC.date) + ',' + day + out + ')']);
  }
  cols.forEach(k => setF_(sh.getRange(REG_FIRST, colNum_(RH[k]), F[k].length, 1), F[k]));
  setF_(sh.getRange(REG_FIRST, colNum_(RH.days), days.length, 1), days);
  [['per', 'на місяць'], ['type', 'тип'], ['debt', 'борг на місяць'], ['bud', 'бюджет'], ['wk', 'тиждень'], ['mo', 'місяць'], ['days', 'платежі по днях (30)']]
    .forEach(x => sh.getRange(REG_HEAD, colNum_(RH[x[0]])).setValue(x[1]));
  sh.getRange(1, colNum_(RH.lab), REG_LAST, 2).clearContent();
  regHeaderVals_().forEach(v => {
    sh.getRange(v[0], colNum_(RH.lab)).setValue(v[1]);
    dashPut_(sh.getRange(v[0], colNum_(RH.val)), v[2]);
  });
  const S = k => '$' + RH.val + '$' + k, O = (r, rows) => sh.getRange(r, colNum_(RH.opt), rows.length, 2).setValues(rows);
  const T = (r, n) => '$' + RH.opt + '$' + r + ':$' + RH.last + '$' + (r + n - 1);
  sh.getRange(1, colNum_(RH.opt), 30, 2).clearContent();
  O(1, [['charttype', 'bar'], ['max', ''], ['color1', DKC.violet], ['color2', DKC.blue]]);
  dashPut_(sh.getRange(2, colNum_(RH.last)), '=MAX(' + S(1) + ',' + S(4) + ',1)');
  O(6, [['charttype', 'bar'], ['max', ''], ['color1', DKC.red], ['color2', DKC.green]]);
  dashPut_(sh.getRange(7, colNum_(RH.last)), '=MAX(' + S(1) + ',' + S(7) + ',1)');
  O(11, [['charttype', 'bar'], ['max', ''], ['color1', DKC.green], ['color2', DK.lineHead]]);
  dashPut_(sh.getRange(12, colNum_(RH.last)), '=MAX(' + S(14) + '+' + S(15) + ',1)');
  O(16, [['charttype', 'column'], ['color', DKC.orange], ['ymin', 0]]);
  O(21, [['charttype', 'bar'], ['max', ''], ['color1', DKC.lime], ['color2', DK.lineHead]]);
  dashPut_(sh.getRange(22, colNum_(RH.last)), '=MAX(' + S(28) + ',' + S(30) + ',1)');
  sh.hideColumns(colNum_(RH.per), last - colNum_(RH.per) + 1);
  // плитки
  const money = x => 'TEXT(' + x + ',"#,##0")&" ₴"', dm = x => 'TEXT(' + x + ',"dd.mm")', tiles = [
    { c: 1, color: DKC.violet,
      t: '="💰 СОБІ Й ІНВЕСТИЦІЇ / МІС · СОБІ "&TEXT(' + S(2) + ',"#,##0")&" · ІНВЕСТ. "&TEXT(' + S(3) + ',"#,##0")',
      big: '=' + money(S(4)) + '&IF(' + S(1) + '>0,"  ·  "&TEXT(' + S(4) + '/' + S(1) + ',"0%")&" доходу","")',
      sub: '=IF(' + S(4) + '=0,"Додайте «' + CAT_SELF + '» чи «' + CAT_INVEST + '» нижче (є приклади з «ні»)",SPARKLINE($' + RH.val + '$2:$' + RH.val + '$3,' + T(1, 4) + '))' },
    { c: 3, color: DKC.blue, t: '🔁 ПІДКЛЮЧЕНО РЕГУЛЯРНИХ', big: '=' + S(10),
      sub: '="💸 "&' + S(11) + '&" витрат · 💵 "&' + S(12) + '&" доходів"&IF(' + S(13) + '>0," · 💡 "&' + S(13) + '&" прикладів","")' },
    { c: 5, color: DKC.green, t: '="💵 ЛИШАЄТЬСЯ / МІС"&IF(' + S(1) + '>0," · ОБОВ\'ЯЗКОВІ "&TEXT(' + S(9) + ',"0%"),"")&IF(' + S(25) + '>0," · ПІСЛЯ БЮДЖЕТІВ","")',
      big: '=' + S(8), fmt: F_MONEY,
      sub: '=IF(' + S(1) + '=0,"Додайте дохід («Зарплата») нижче",SPARKLINE($' + RH.val + '$26:$' + RH.val + '$27,' + T(6, 4) + '))' },
    { c: 7, color: DKC.amber, t: '="📅 ЦЕЙ МІСЯЦЬ · ЩЕ "&' + money(S(16)) + '&IF(' + S(17) + '>0," · ⚠️ "&' + S(17) + '&" ПРОСТРОЧЕНО","")',
      big: '=' + S(14) + '&" / "&(' + S(14) + '+' + S(15) + ')&" ✓"',
      sub: '=IF(' + S(14) + '+' + S(15) + '=0,"Цього місяця регулярних немає",SPARKLINE($' + RH.val + '$14:$' + RH.val + '$15,' + T(11, 4) + '))' },
    { c: 9, color: DKC.orange, t: '="⏭ 30 ДНІВ · НАЙБЛИЖЧИЙ: "&IF(' + S(18) + '=0,"НЕМАЄ",' + S(20) + '&" "&' + dm(S(18)) + '&" · "&' + money(S(21)) + ')',
      big: '=' + S(22), fmt: F_MONEY,
      sub: '=SPARKLINE($' + RH.days + '$' + REG_FIRST + ':$' + RH.days + '$' + (REG_FIRST + RH_DAYS - 1) + ',' + T(16, 3) + ')' },
    { c: 11, color: DKC.pink, t: '💳 БОРГИ Й ЧАСТИНАМИ / МІС', big: '=' + S(6), fmt: F_MONEY,
      sub: '=IF(AND(' + S(23) + '<=0,' + S(37) + '<=0),"Борг чи частинами: колонка K «Вид»","залишок "&' + money(S(23)) + '&IF(' + S(37) + '>0," · мені винні "&' + money(S(37)) + ',""))' },
    { c: 13, color: DKC.lime, t: '="🛒 БЮДЖЕТИ · ТИЖДЕНЬ "&' + dm(S(33)) + '&"–"&' + dm(S(33) + '+6'),
      big: '=IF(' + S(25) + '=0,"немає",' + money(S(28)) + '&" / "&' + money(S(30)) + ')',
      sub: '=IF(' + S(25) + '=0,"Вид «' + RK.budget + '»: сума на місяць для категорії",SPARKLINE($' + RH.val + '$28:$' + RH.val + '$29,' + T(21, 4) + '))' },
    { c: 15, color: DKC.blue, t: '="🧾 ЛІМІТИ БОРГІВ · ВПИСАНО "&' + S(34),
      big: '=IF(' + S(34) + '=0,"немає",IF(' + S(35) + '>0,"⛔ "&' + S(35) + '&" понад",IF(' + S(36) + '>0,"⚠ "&' + S(36) + '&" близько","✓ у межах")))',
      sub: '=IF($' + RL.max + '$' + (REG_LIM_FIRST + 2) + '<>"","усі борги: вільно "&' + money('$' + RL.free + '$' + (REG_LIM_FIRST + 2)) + ',IF(' + S(24) + '<>"","частинами вільно "&' +
        money(S(24)) + ',"Таблиця лімітів праворуч, з колонки W"))' },
  ];
  tiles.forEach(x => {
    const box = sh.getRange(1, x.c, 3, 2);
    box.setBackground(DK.tile).setBorder(true, true, true, true, null, null, DK.bg, dashThick_());
    [1, 2, 3].forEach(r => sh.getRange(r, x.c, 1, 2).merge());
    dashPut_(sh.getRange(1, x.c), x.t);
    dashPut_(sh.getRange(2, x.c), x.big);
    dashPut_(sh.getRange(3, x.c), x.sub);
    sh.getRange(1, x.c).setFontSize(8).setFontWeight('bold').setFontColor(DK.muted);
    sh.getRange(2, x.c).setFontSize(18).setFontWeight('bold').setFontColor(x.color).setNumberFormat(x.fmt || F_NUM);
    sh.getRange(3, x.c).setFontSize(9).setFontColor(DK.muted);
  });
  sh.setRowHeight(1, 22); sh.setRowHeight(2, 40); sh.setRowHeight(3, 26);
  // кольори в шапці: «лишається» нижче нуля, прострочено, ліміти понад (наші правила лише в рядках 1–3)
  const ours = r => { try { return r.getRanges().every(g => g.getLastRow() <= 3); } catch (e) { return false; } };
  const keep = sh.getConditionalFormatRules().filter(r => !ours(r)), B = () => SpreadsheetApp.newConditionalFormatRule();
  sh.setConditionalFormatRules([B().whenNumberLessThan(0).setFontColor(DKC.red).setRanges([sh.getRange('E2:F2')]).build(),
    B().whenTextContains('⚠️').setFontColor(DKC.red).setRanges([sh.getRange('G1:H1')]).build(),
    B().whenTextStartsWith('⛔').setFontColor(DKC.red).setRanges([sh.getRange('O2:P2')]).build(),
    B().whenTextStartsWith('⚠').setFontColor(DKC.amber).setRanges([sh.getRange('O2:P2')]).build()].concat(keep));
  // пояснення: примітки на заголовках
  sh.getRange(REG_HEAD, 1).setNote(REG_NOTE_A);
  sh.getRange(REG_HEAD, 9).setNote('«так»: правило ставить плани. «ні»: нічого не планує (так стоять приклади шаблону).');
  sh.getRange(REG_HEAD, 10).setNote('Пише скрипт: наступний платіж, сплачено цього місяця, прострочено; для боргу ще залишок; для бюджету: витрачено місяця й тижня. ' +
    'Шапка вгорі рахує з цієї колонки.');
  return true;
}

/* ---------- вставлені рядки (версія 0.5.25, B-47) ---------- */

/*
 * Скрипт читає рядки REG_FIRST…REG_LAST, службові формули стоять у кожному з них, а праворуч на своїх місцях ліміти (W5…AC14) і «💰 Накопичення»
 * (W16…AC31). Ви вставили рядок: у новому формул немає (його не видно в «Борги / міс» і «Лишається»), останній рядок опинився під таблицею,
 * а ліміти й накопичення з'їхали (видалили рядок: навпаки). Перед синхронізацією планів, після правки «Регулярних» і раз на добу:
 *   1) рядки впритул під таблицею (назва й сума) переходять на вільне місце чи замість прикладу; нечіпаний приклад прибирається; місця немає: каже J;
 *   2) ліміти й накопичення повертаються на свої місця з вашими числами;
 *   3) бракує службової формули чи підсумки шапки зсунулись: шапка й службові колонки пишуться заново.
 */
const REG_FIX_PROP = 'reg_fix', REG_BELOW = 30;

/** → null (не час) або { moved: [назви], left: [назви], blocks, formulas } */
function regRowsFix_(ss, sh) {
  sh = sh || ss.getSheetByName(REG_SHEET);
  if (!sh || !regIsX_(sh)) return null;
  const dp = PropertiesService.getDocumentProperties(), mark = todayKey_(ss) + '|' + (dp.getProperty('reg_edit') || '');
  if (dp.getProperty(REG_FIX_PROP) === mark) return null;
  dp.setProperty(REG_FIX_PROP, mark);
  const out = { moved: [], left: [], blocks: false, formulas: false };
  regBelowFix_(sh, out);
  out.blocks = regBlocksFix_(sh);
  const c0 = colNum_(RH.per), days = colNum_(RH.days) - c0;
  if (sh.getMaxColumns() < colNum_(RH.last)) return out;
  const f = sh.getRange(REG_FIRST, c0, REG_LAST - REG_FIRST + 1, days + 1).getFormulas(), lab = regHeaderVals_();
  const labs = sh.getRange(1, colNum_(RH.lab), lab[lab.length - 1][0], 1).getValues();
  if (f.some((r, i) => r.some((x, k) => !x && (k !== days || i < RH_DAYS))) || lab.some(x => String(labs[x[0] - 1][0]) !== x[1])) {
    const below = Math.min(REG_BELOW, sh.getMaxRows() - REG_LAST);
    if (below > 0) sh.getRange(REG_LAST + 1, c0, below, days + 1).clearContent();
    regHeader_(ss); regColors_(ss, true);                                  // колір рядка (RH.key) теж
    out.formulas = true;
  }
  return out;
}

const REG_LOW_MARK = '⚠️ не рахується: таблиця читає рядки ';
/** 1) Рядки впритул під REG_LAST (і ті, про які «Стан» уже каже, що вони не рахуються). Після порожнього рядка чи нотатки: ваше (архів), не чіпаємо. */
function regBelowFix_(sh, out) {
  const n = Math.min(REG_BELOW, sh.getMaxRows() - REG_LAST), w = regWidth_(sh);
  if (n < 1) return;
  const low = sh.getRange(REG_LAST + 1, 1, n, w).getValues();
  if (!low.some(r => String(r[0]).trim() && (Number(r[2]) > 0 || String(r[10]).trim()))) return;
  const notes = sh.getRange(REG_LAST + 1, 1, n, 1).getNotes().map(x => x[0]), room = regRoomRead_(sh).room;
  let next = true;
  low.forEach((r, k) => {
    const name = String(r[0]).trim(), at = REG_LAST + 1 + k;
    if (!name || !(Number(r[2]) > 0 || String(r[10]).trim())) { next = false; return; }   // порожній рядок чи ваша нотатка під таблицею
    if (!next && String(r[9]).indexOf(REG_LOW_MARK) !== 0) return;
    const wipe = () => { sh.getRange(at, 1, 1, w).clearContent(); sh.getRange(at, 1).setNote(''); };
    if (regRank_(r.slice(0, REG_IN_N), notes[k]) === 2) { const e = room.length && !room[0].ex ? room.shift() : null; if (e) put(e); wipe(); return; }
    const to = room.shift();
    if (!to) { out.left.push(name); sh.getRange(at, 10).setValue(REG_LOW_MARK + REG_FIRST + '–' + REG_LAST + '; звільніть там рядок, і цей перейде сам'); return; }
    put(to); wipe(); out.moved.push(name);
    function put(t) { sh.getRange(REG_FIRST + t.i, 1, 1, w).setValues([r]); sh.getRange(REG_FIRST + t.i, 1).setNote(notes[k] || ''); }
  });
}

/** 2) Ліміти (W5…AC14) і «💰 Накопичення» (W16…AC31) на своїх місцях? Ні: зібрати з вашими числами заново. → чи було що робити */
function regBlocksFix_(sh) {
  const c0 = colNum_(RL.name), w = REG_LIM_COLS.length, top = REG_LIM_FIRST, n = Math.min(sh.getMaxRows(), SAV_TOTAL + REG_BELOW) - top + 1;
  if (n < SAV_TOTAL - top + 1) return false;
  const v = sh.getRange(top, c0, n, w).getValues(), at = (x, from) => v.findIndex((r, i) => i >= from && String(r[0]).trim() === x);
  const h = at(SAV_COLS[0], 0), t = h < 0 ? -1 : at('Разом', h + 1);
  if (h < 0 || t < 0 || (h === SAV_HEAD - top && t === SAV_TOTAL - top)) return false;       // на місці (чи накопичень ще немає)
  const f = sh.getRange(top, c0, n, w).getFormulas(), idx = c => colNum_(c) - c0;
  const lim = v.slice(0, h).filter((r, i) => f[i][idx(RL.state)]), sav = v.slice(h + 1, t).filter((r, i) => f[h + 1 + i][idx(RS.state)]);
  // перші три ліміти на своїх місцях за назвою (видалили їхній рядок: назва знову, числа порожні)
  const first = REG_LIM_START.map(x => lim.find(r => String(r[0]).trim() === x) || [x, '', '', '', '', '', '']);
  const rest = lim.filter(r => REG_LIM_START.indexOf(String(r[0]).trim()) < 0), pad = (a, k) => a.slice(0, k).concat(Array.from({ length: Math.max(0, k - a.length) }, () => ['', '', '', '', '', '', '']));
  const L = first.concat(pad(rest, REG_LIM_LAST - REG_LIM_FIRST + 1 - first.length)), S = pad(sav, SAV_LAST - SAV_FIRST + 1);
  const area = sh.getRange(top, c0, t + 1, w);
  area.clearContent(); area.clearDataValidations(); area.setBackground(null).setFontWeight('normal');
  sh.getRange(REG_LIM_FIRST, c0, L.length, 3).setValues(L.map(r => r.slice(0, 3)));
  sh.getRange(REG_LIM_FIRST, colNum_(RL.ok), L.length, 1).setValues(L.map(r => [r[idx(RL.ok)]]));
  sh.getRange(SAV_FIRST, c0, S.length, 4).setValues(S.map(r => r.slice(0, 4)));
  sh.getRange(SAV_FIRST, colNum_(RS.upd), S.length, 1).setValues(S.map(r => [r[idx(RS.upd)]]));
  regLimitsBuild_(sh); savingsBuild_(sh);
  return true;
}

/* ---------- порядок рядків і кольори (версія 20) ---------- */

const REG_TOP = [CAT_SELF, CAT_INVEST];
/** Чиста функція: група рядка для порядку. 0: «Заплати собі» й «Інвестиції», 1: ваші, 2: приклади шаблону з «ні», 3: порожні. */
function regRank_(r, note) {
  const name = String(r[0]).trim(), cat = String(r[1]).trim();
  if (!r.slice(0, 9).concat(r.slice(10, REG_IN_N)).some(v => v !== '' && v !== null)) return 3;
  if (REG_TOP.indexOf(cat) >= 0) return 0;
  const ex = String(note || '').indexOf(REG_EX_MARK) === 0 && REG_EXAMPLES.some(x => x[0] === name) && String(r[8]).trim() === MOD_NO;
  return ex ? 2 : 1;
}

/** Переставити рядки: «Заплати собі» й «Інвестиції», ваші, приклади, порожні (усередині групи порядок той самий). → чи переставлено */
function regOrder_(ss) {
  const sh = ss.getSheetByName(REG_SHEET);
  if (!sh) return false;
  const n = REG_LAST - REG_FIRST + 1, rng = sh.getRange(REG_FIRST, 1, n, regWidth_(sh));
  const v = rng.getValues(), notes = sh.getRange(REG_FIRST, 1, n, 1).getNotes().map(x => x[0]);
  const idx = v.map((r, i) => ({ i: i, k: regRank_(r, notes[i]), t: REG_TOP.indexOf(String(r[1]).trim()) }));
  idx.sort((a, b) => a.k - b.k || (a.k === 0 ? a.t - b.t : 0) || a.i - b.i);
  if (idx.every((x, j) => x.i === j)) return false;
  rng.setValues(idx.map(x => v[x.i]));
  sh.getRange(REG_FIRST, 1, n, 1).setNotes(idx.map(x => [notes[x.i] || '']));
  return true;
}

/**
 * Стиль рядків (версія 0.5.11: пише скрипт прямо в клітинки, без умовного форматування, яке в частині таблиць не трималось).
 *  - «так»: світлий фон групи категорії, назва на яскравішому тлі того ж кольору, назва й сума жирні.
 *  - «ні» (і приклади), закриті й сплачені борги: ледь сірий фон, блідий сірий курсив.
 *  - Порожні: білі. Між рядками білі смуги: рядки читаються як картки.
 * Ставиться при кожному оновленні планів і одразу при правці рядка (onEdit). Ширина: A…U (стара будова A…J).
 * Палітра: [ключ, світлий, яскравий]; ключ: «self» («Заплати собі», «Інвестиції»), тип категорії або група витрат з «Довідника».
 */
const REG_PAL_TYPE = [['self', '#f1e9fe', '#d9c6fb'], [T_IN, '#e7f6eb', '#b9e6c6'], [T_SAVE, '#ece9fb', '#cdc5f6'], [T_DEBT, '#fde9ec', '#f5bcc6'],
  [T_TAX, '#fff1e1', '#fbd1a2'], [T_RESERVE, '#fff7d9', '#ffdf85']];
const REG_PAL_WORD = [[/дім|житл|комун/i, '#fff0e5', '#fbcca9'], [/підписк|навчан/i, '#e8f1fe', '#b9d4fb'], [/транспорт|таксі|авто/i, '#e3f5f3', '#b0e1da'],
  [/їжа|кава|доставк|продукт/i, '#fdf7da', '#f3df92'], [/діти|тварин/i, '#fde9f3', '#f2bfdb'], [/розваг|подарун/i, '#f3eafd', '#d9c0f8'],
  [/покупк/i, '#e5f5fa', '#b4dfee'], [/благод/i, '#edf6e6', '#c7e4ae'], [/здоров|догляд/i, '#fdeaea', '#f3bdbd']];
const REG_PAL_MORE = [['#eef2fb', '#c6d4f2'], ['#eef7e9', '#c9e6bb'], ['#faeef5', '#eac2d8'], ['#f8f3e6', '#e6d5a8']];
const REG_OFF_BG = '#f8f9fa', REG_OFF_FG = '#b3b8bd', REG_ON_FG = '#202124', REG_ON_NOTE = '#3c4043', REG_GAP = '#ffffff', REG_NOTE_FG = '#5f6368';
const REG_STYLE_N = REG_N;                                           // A…U
const REG_SCRIPT_COLS = [9, 16, 17, 18, 19, 20];                     // J, Q…U: пише скрипт (індекси від 0)

/** Чиста функція: [[ключ, світлий, яскравий]] для типів і груп витрат з «Довідника». */
function regPalette_(groups) {
  let k = 0;
  return REG_PAL_TYPE.concat(groups.filter((g, i) => g && groups.indexOf(g) === i).map(g => {
    const w = REG_PAL_WORD.find(x => x[0].test(g)), m = REG_PAL_MORE[k % REG_PAL_MORE.length];
    if (!w) k++;
    return [g, w ? w[1] : m[0], w ? w[2] : m[1]];
  }));
}

/** Чиста функція: ключ кольору рядка. dict: { категорія: [тип, група] } */
function regKey_(cat, dict) {
  if (REG_TOP.indexOf(cat) >= 0) return 'self';
  const d = dict[cat];
  if (!d) return '';
  return d[0] === T_SPEND ? d[1] : d[0];
}

/** Чиста функція: стиль рядків. rows: [[A…J]] або [[A…U]] → { bg, fg, w, st } (масиви n × ширина рядка) */
function regStyleOf_(rows, dict, pal) {
  const map = {}, out = { bg: [], fg: [], w: [], st: [] };
  pal.forEach(p => { map[p[0]] = p; });
  rows.forEach(r => {
    const n = r.length, row = v => new Array(n).fill(v), note = (x, i, c) => (REG_SCRIPT_COLS.indexOf(i) >= 0 ? c : x);
    const empty = !String(r[0]).trim() && !String(r[1]).trim();
    const done = n >= REG_N && (String(r[15] === null ? '' : r[15]).trim() !== '' || (r[17] !== '' && r[17] !== null && r[17] !== undefined && Number(r[17]) <= 0));
    const on = String(r[8]).trim() === 'так' && !done;
    if (empty) { out.bg.push(row(REG_GAP)); out.fg.push(row(REG_ON_FG).map((x, i) => note(x, i, REG_NOTE_FG))); out.w.push(row('normal')); out.st.push(row('normal')); return; }
    if (!on) { out.bg.push(row(REG_OFF_BG)); out.fg.push(row(REG_OFF_FG)); out.w.push(row('normal')); out.st.push(row('italic')); return; }
    const p = map[regKey_(String(r[1]).trim(), dict)] || ['', REG_PAL_MORE[0][0], REG_PAL_MORE[0][1]];
    out.bg.push(row(p[1]).map((x, i) => (i === 0 ? p[2] : x)));
    out.fg.push(row(REG_ON_FG).map((x, i) => note(x, i, REG_ON_NOTE)));
    out.w.push(row('normal').map((x, i) => (i === 0 || i === 2 ? 'bold' : x)));
    out.st.push(row('normal'));
  });
  return out;
}

function regDict_(ss) {
  const d = ss.getSheetByName(DICT_SHEET), out = {}, groups = [];
  if (!d) return { dict: out, groups: groups };
  d.getRange(D_FIRST, 1, D_LAST - D_FIRST + 1, 3).getValues().forEach(r => {
    const c = String(r[0]).trim();
    if (!c) return;
    out[c] = [String(r[1]).trim(), String(r[2]).trim()];
    if (String(r[1]).trim() === T_SPEND) groups.push(String(r[2]).trim());
  });
  return { dict: out, groups: groups };
}

const REG_STYLE_PROP = 'reg_style';                                   // «день|відбиток»: який стиль скрипт востаннє поставив на всі рядки (версія 0.5.24)

/**
 * Стиль рядків r0…r1 (усі, якщо не задано). → true
 * lazy (версія 0.5.24, з оновлення планів): стиль усіх рядків не переписується, якщо він той самий, що скрипт уже поставив сьогодні
 * (раніше: чотири записи по 1100 клітинок за кожної синхронізації, двічі). Раз на добу ставиться завжди: якщо ви перефарбували рядки руками,
 * кольори повернуться наступного дня або щойно рядок зміниться. Правка рядка (onEdit) і кроки таблиці ставлять стиль одразу, як і раніше.
 */
function regStyleRows_(ss, r0, r1, lazy) {
  const sh = ss.getSheetByName(REG_SHEET);
  if (!sh) return false;
  r0 = Math.max(r0 || REG_FIRST, REG_FIRST); r1 = Math.min(r1 || REG_LAST, REG_LAST);
  if (r1 < r0) return false;
  const n = r1 - r0 + 1, w = regWidth_(sh), D = regDict_(ss), st = regStyleOf_(sh.getRange(r0, 1, n, w).getValues(), D.dict, regPalette_(D.groups));
  const full = r0 === REG_FIRST && r1 === REG_LAST, dp = full ? PropertiesService.getDocumentProperties() : null;
  const mark = full ? todayKey_(ss) + '|' + hash32_(JSON.stringify(st)) : '', was = full ? dp.getProperty(REG_STYLE_PROP) : '';
  if (lazy && full && was === mark) return true;
  const rg = sh.getRange(r0, 1, n, w);
  rg.setBackgrounds(st.bg); rg.setFontColors(st.fg); rg.setFontWeights(st.w); rg.setFontStyles(st.st);
  if (full && was !== mark) dp.setProperty(REG_STYLE_PROP, mark);
  return true;
}

/**
 * Увесь стиль: рядки, білі смуги між ними, прибрати старі правила кольорів. force: ставити все зараз (збирання аркуша, кроки таблиці).
 * Без force (оновлення планів, версія 0.5.24): рамки, ключ кольору й прибирання старих правил раз на добу, а стиль рядків лише коли змінився.
 */
function regColors_(ss, force) {
  const sh = ss.getSheetByName(REG_SHEET);
  if (!sh || !ss.getSheetByName(DICT_SHEET)) return false;
  if (!force && String(PropertiesService.getDocumentProperties().getProperty(REG_STYLE_PROP) || '').slice(0, 10) === todayKey_(ss)) return regStyleRows_(ss, null, null, true);
  const r0 = REG_FIRST, area = sh.getRange(REG_FIRST, 1, REG_LAST - REG_FIRST + 1, regWidth_(sh));
  const old = rule => { try { const c = rule.getBooleanCondition(); return rule.getRanges().every(g => g.getRow() === r0) && c && String(c.getCriteriaValues()[0]).indexOf('$I' + r0) >= 0; } catch (e) { return false; } };
  const rules = sh.getConditionalFormatRules();
  if (rules.some(old)) sh.setConditionalFormatRules(rules.filter(r => !old(r)));
  // ключ кольору формулою (довідково; так само рахує regKey_): своя категорія «собі»/«інвестиції», тип або група витрат
  const P = [];
  for (let r = REG_FIRST; r <= REG_LAST; r++) {
    P.push(['=IF($A' + r + '="","",IF(OR(' + REG_TOP.map(c => '$B' + r + '="' + c + '"').join(',') + '),"self",IF($' + RH.type + r + '="' + T_SPEND + '",IFERROR(VLOOKUP($B' + r +
      ",'" + DICT_SHEET + "'!$A$" + D_FIRST + ':$C$' + D_LAST + ',3,FALSE),""),$' + RH.type + r + ')))']);
  }
  ensureSize_(sh, REG_LAST, colNum_(RH.last));
  setF_(sh.getRange(REG_FIRST, colNum_(RH.key), P.length, 1), P);
  sh.getRange(REG_HEAD, colNum_(RH.key)).setValue('колір');
  area.setBorder(null, null, null, null, null, true, REG_GAP, SpreadsheetApp.BorderStyle ? SpreadsheetApp.BorderStyle.SOLID_MEDIUM : null);
  return regStyleRows_(ss, null, null, !force);
}

/** Шапка «Регулярних» нового вигляду? (крок 18; стара будова з підсумками в R:S теж рахується) */
function regHeaderNew_(ss) {
  const sh = ss.getSheetByName(REG_SHEET);
  const at = h => !!sh && sh.getMaxColumns() >= colNum_(h.last) && String(sh.getRange(10, colNum_(h.lab)).getValue()) === 'увімкнено' &&
    String(sh.getRange(REG_FIRST, colNum_(h.per)).getFormula()).indexOf('=IF(OR(') === 0;
  return at(RH) || at(RH_OLD);
}

/** Ключ кольору формулою вже є? (крок 20: стара будова в P, нова в AG) */
function regKeyOk_(ss) {
  const sh = ss.getSheetByName(REG_SHEET);
  if (!sh) return true;
  const f = c => sh.getMaxColumns() >= colNum_(c) && String(sh.getRange(c + REG_FIRST).getFormula()) !== '';
  return f(RH.key) || (!regIsX_(sh) && f(RH_OLD.key));
}

/** Ваші правила: без вимкнених прикладів шаблону. */
function regOwn_(ss) { return regList_(ss).filter(r => r.on || !r.ex); }

/** Чиста функція: вид з клітинки (порожньо й невідоме: платіж). */
function regKind_(v) { const k = String(v || '').trim(); return REG_KINDS.indexOf(k) >= 0 ? k : RK.pay; }

/** Правила з аркуша: [{ i, name, cat, amt, day, per, from, to, who, on, ex, hint, kind, total, fee, bank, lim, closed, debt, budget, cash, est, flexSet, bankLeft }]. */
function regList_(ss) { return regListAll_(ss).filter(regReady_); }
/** Чиста функція: рядок готовий стати правилом: назва, категорія, сума. */
function regReady_(x) { return !!x.name && !!x.cat && x.amt > 0; }
/** Те саме з неповними рядками (версія 0.5.26: «Розстрочка на картку», де платежу ще немає). */
function regListAll_(ss) {
  const sh = ss.getSheetByName(REG_SHEET), tz = ss.getSpreadsheetTimeZone();
  if (!sh) return [];
  const x30 = regIsX_(sh), n = REG_LAST - REG_FIRST + 1;
  const notes = sh.getRange(REG_FIRST, 1, n, 1).getNotes();
  const flex = regHasFlex_(sh) ? sh.getRange(REG_FIRST, colNum_(REG_FLEX.col), n, 1).getValues() : [];
  const banks = x30 ? regBankAll_() : {};                              // версія 0.5.19: звірки з банком (37_Debts.gs)
  return sh.getRange(REG_FIRST, 1, n, x30 ? REG_IN_N : 9).getValues().map((r, i) => {
    const kind = x30 ? regKind_(r[10]) : RK.pay, debt = REG_DEBT_KINDS.indexOf(kind) >= 0, bk = debt ? banks[String(r[0]).trim()] : null;
    return {
      i: i, name: String(r[0]).trim(), cat: String(r[1]).trim() || REG_KIND_CAT[kind] || '', amt: Number(r[2]) || 0,
      day: Math.max(1, Math.min(31, Math.round(Number(r[3]) || 1))),
      per: REG_PER.indexOf(String(r[4]).trim()) >= 0 ? String(r[4]).trim() : REG_PER[0], from: dateKey_(r[5], tz) || '', to: dateKey_(r[6], tz) || '',
      who: String(r[7] || '').trim(), on: String(r[8]).trim() !== 'ні',
      ex: String(notes[i][0] || '').indexOf(REG_EX_MARK) === 0 && REG_EXAMPLES.some(x => x[0] === String(r[0]).trim()),   // перейменували: уже ваш
      hint: String(notes[i][0] || '').replace(/^💡 Приклад шаблону:?\s*/, '').replace(/\s*Свій: поправте й поставте «так»\.$/, '').replace(/\.$/, ''),
      kind: kind, debt: debt, budget: kind === RK.budget,
      cash: x30 && kind === RK.credit ? cashDays_(String(r[13] || '').trim() || String(r[0])) : 0,   // версія 0.5.27 (B-61): «Кредит готівкою на N днів»: N
      est: debt && String(notes[i][0] || '').indexOf(LOAN_EST) === 0,   // версія 0.5.27 (B-62): платіж і суму скрипт порахував за минулими позиками
      total: x30 && debt ? Math.max(0, Number(r[11]) || 0) : 0, fee: x30 && debt && kind !== RK.parts ? Math.max(0, Number(r[12]) || 0) : 0,
      bank: x30 ? String(r[13] || '').trim() : '', lim: x30 ? String(r[14] || '').trim() : '',
      closed: x30 && r[15] !== '' && r[15] !== null && r[15] !== undefined ? (dateKey_(r[15], tz) || String(r[15]).trim()) : '',
      flexSet: flex[i] ? String(flex[i][0] || '').trim() : '',
      bankLeft: bk && typeof bk.v === 'number' && Number(bk.at) > 0 ?
        { v: bk.v, at: Number(bk.at), was: typeof bk.was === 'number' ? bk.was : null, day: Utilities.formatDate(new Date(Number(bk.at)), tz, 'yyyy-MM-dd') } : null,
    };
  });
}

/** Чиста функція: дата платежу правила в місяці ym або '' (не той місяць за періодичністю, поза «з» / «до»). */
function regDate_(rule, ym, today) {
  const anchor = Number((rule.from || today).slice(5, 7)), mon = Number(ym.slice(5, 7));
  if (rule.per === 'щокварталу' && (((mon - anchor) % 3) + 3) % 3 !== 0) return '';
  if (rule.per === 'щороку' && mon !== anchor) return '';
  const d = ym + '-' + pad2_(Math.min(rule.day, Number(lastDayOf_(ym).slice(8))));
  if (rule.from && d < rule.from) return '';
  if (rule.to && d > rule.to) return '';
  return d;
}

/** Факт або чернетка (не план, не порожній рядок, не майбутній рядок без статусу). */
const regFact_ = (o, today) => !o.blank && !!o.key && Number(o.b) > 0 && (o.e === STATUS_FACT || o.e === STATUS_DRAFT || (o.e === '' && o.key <= today));
/** Чиста функція: коментар з тегом іншого правила чи боргу (такий факт не закриває план за категорією й сумою). */
function regTaggedOther_(d, name) {
  d = String(d || '');
  const tag = [REG_TAG, DEBT_TAG].find(t => d.indexOf(t) === 0);
  if (!tag) return false;
  const rest = d.slice(tag.length);
  return !(rest === name || rest.indexOf(name + ':') === 0 || rest.indexOf(name + ' · ') === 0);
}

/** Чиста функція (версія 0.5.21, B-16): коментар рядка належить плану key: сам ключ або ключ і ваш текст після « · ». */
function planOf_(d, key) { d = String(d || ''); return d === key || d.indexOf(key + ' · ') === 0; }
/** Чиста функція (версія 0.5.21, B-16): ваш текст, дописаний до коментаря плану (чи виконаного плану) після « · », без «✓ факт …» і «ваш ☑». */
function planTail_(d, key) {
  d = String(d || '');
  if (d.indexOf(key + ' · ') !== 0) return '';
  let x = d.slice(key.length + 3);
  const m = new RegExp('^' + DONE_MARK + ' \\d\\d\\.\\d\\d\\.\\d{4} · −?[\\d\\s]+ ₴(?: · |$)').exec(x);
  if (m) x = x.slice(m[0].length);
  return x.split(' · ').filter(t => t && t !== HAND_MARK).join(' · ');
}
/** Чиста функція (версія 0.5.21, B-16): рядок плану key у журналі: спершу точний коментар, далі з вашим дописаним текстом. → рядок або undefined */
function planRow_(rows, key) {
  return rows.find(o => isPlan_(o.e) && o.d === key && o.key) || rows.find(o => isPlan_(o.e) && o.key && planOf_(o.d, key) && !doneParse_(o.d));
}

/**
 * Версія 0.5.28 (B-38): «Назва в банку» = «усі платежі категорії»: план не одного отримувача, а всієї категорії (комуналка: газ, світло, вода окремо).
 * Позначку пишете ви чи вивчає синхронізація (regSession_); діє, коли правило в категорії одне. Імпорт з банку такого отримувача не шукає.
 */
const REG_ANY = 'усі платежі категорії';
/** Чиста функція: у «Назві в банку» позначка «усі платежі категорії» (регістр і пробіли довкола не важать). */
function regAny_(bank) { return String(bank || '').trim().toLowerCase() === REG_ANY; }
/** Чиста функція: серед фактів є день з платежами щонайменше двом різним отримувачам (рядки з банку: за отримувачем чи описом; ваші: за коментарем). */
function regSession_(list) {
  const by = {};
  (list || []).forEach(o => {
    const who = o.bank && o.bank[0] ? payeeKey_(regRowPayee_(o)) || String(o.bank[1] || '').trim().toLowerCase() : String(o.d || '').trim().toLowerCase();
    if (!o.key || !who) return;
    (by[o.key] = by[o.key] || {})[who] = 1;
  });
  return Object.keys(by).some(k => Object.keys(by[k]).length >= 2);
}

/** Чиста функція: отримувач є в тексті (коментар рядка з банку: опис · ім'я · …), від 4 літер. */
function payeeIn_(bank, text) {
  const k = payeeKey_(bank);
  return k.length >= 4 && payeeKey_(text).indexOf(k) >= 0;
}

/** Чиста функція: що записати в «Назву в банку» з рядка журналу з банку: ім'я після опису в коментарі (так його пише імпорт), інакше опис. */
function regRowPayee_(o) {
  const desc = String(o.bank && o.bank[1] || ''), parts = String(o.d || '').split(' · '), i = parts.indexOf(desc);
  const who = i >= 0 && parts[i + 1] && !/^(«|⏳|комісія|надходження|за історією|зазвичай|💡|↩|частина|разом з)/.test(parts[i + 1]) ? parts[i + 1] : '';
  return payeeShow_(who, desc);
}

/**
 * Чиста функція: які плани мають стояти в журналі (want) і які прибрати навіть з минулою датою (paid: місяць уже
 * сплачено, правило видалено чи вимкнено, борг закрито). Від місяця з датою «сьогодні − 5 днів» до horizon (борги: від «З»).
 * Борги рахує regDebtWanted_ (37_Debts.gs) першими: їхні факти з тегом не дістануться іншим правилам.
 * Місяць сплачено (версія 0.5.15): факт з тегом плану; факт тієї ж категорії ±5 днів (±25 % суми, назва в коментарі; надходження: будь-яка сума);
 * чи раніше, у періоді від зарплати до дати плану (AJ плану, ±25 %); чи відомому отримувачу («Назва в банку»); з версії 0.5.25 (B-48) і до PLAN_LATE
 * днів пізніше, якщо план прострочено (сума ±10 %): спершу закривається старіший місяць. Частини («… · частина · …»)
 * додаються: від 90 % плану сплачено, менше: план на залишок. Збіг за категорією з банку, а «Назви в банку» ще немає: state.learn (отримувач).
 * types: { категорія: тип } (надходження з «Довідника»). Версія 39: «раніше» це місяць плану (planEarly_); назва правила в коментарі факту тієї ж
 * категорії теж закриває план місяця; done: які плани виконано і яким фактом (для «☑ план виконано» в журналі й «📏 План і факт»).
 * Версія 0.5.28 (B-38): у категорії одне ввімкнене правило з «Назвою в банку» = «усі платежі категорії» (REG_ANY; комуналка: газ, світло, вода окремими
 * платежами): усі платежі категорії у вікні місяця (від початку місяця плану до початку вікна наступного плану) складаються. Разом від 75 % плану
 * (REG_TOL): місяць сплачено, факт = їхня сума; менше: план на залишок (state.got, part: для підказки на рядку плану). Платіж, більший за план на
 * чверть: не частина. Позначки ще немає («Назва в банку» порожня): синхронізація вивчає її сама, коли в один день є платежі категорії двом різним
 * отримувачам (state.learn = REG_ANY; діє одразу); не для «Комісій й відсотків банку».
 * Ваш «☑ план виконано» на залишку: місяць виконано фактом = сплачене. used: факти, які пішли в плани (темп «як зараз» їх не рахує вдруге, B-39).
 * → { want: [{ key, date, amount, cat, who, rule }], paid: [key], state: { rule.i: { next, paidYm, over, learn, got, gotN, gotOf, … } },
 *   done: [{ key, rule, plan, fact, date }], hand: [key] (версія 0.5.25: ваш «☑», до якого раніше дописано «✓ факт …», а такого факту вже немає),
 *   part: [{ key, got, n, of }], used: [{ row, key, amt, c, e, plan }] }
 */
function regWanted_(rules, rows, today, horizon, types) {
  const want = [], paid = [], state = {}, claimed = {}, done = [], byName = {}, hand = [], partial = [], used = [], perCat = {};
  rules.forEach(r => { if (!byName[r.name]) byName[r.name] = r; });
  rules.forEach(r => { if (r.on && !r.debt && r.cat) perCat[r.cat] = (perCat[r.cat] || 0) + 1; });   // і бюджети: у категорії з бюджетом план не «один»
  // версія 0.5.20: тег правила (не боргу) на факті іншої категорії більше не діє: ви змінили категорію операції, що закрила план
  const staleTag = o => { const r = byName[planRuleOf_(o.d)]; return !!r && !r.debt && !!r.cat && o.c !== r.cat; };
  const facts = rows.filter(o => regFact_(o, today));
  rules.filter(r => r.debt).concat(rules.filter(r => !r.debt)).forEach(rule => {
    const st = state[rule.i] = { next: '', paidYm: '', over: '' };
    if (!rule.on || rule.budget) return;
    if (rule.debt) {
      regDebtWanted_(rule, rows, facts, claimed, today, horizon, want, paid, st);
      (st.done || []).forEach(x => done.push(Object.assign({ rule: rule.i }, x))); (st.hand || []).forEach(x => hand.push(x));
      return;
    }
    const inc = (types || {})[rule.cat] === T_IN;                                 // В: зарплата своєї категорії ±5 днів: будь-яка сума
    // версія 0.5.28 (B-38): платежі категорії складаються: у «Назві в банку» позначка REG_ANY (ваша чи вивчена), і правило в категорії одне
    const alone = !inc && perCat[rule.cat] === 1, anyPayee = alone && regAny_(rule.bank);
    const canLearnAny = alone && !rule.bank && rule.cat !== CAT_FEE && rule.name !== GRACE_RULE;
    let learnedAny = false;                                                       // вивчено цього разу: наступні місяці вже з позначкою
    const use = (o, key) => { if (typeof o.row === 'number') used.push({ row: o.row, key: o.key, amt: round2_(Number(o.b) || 0), c: o.c, e: o.e, plan: key }); };
    let ym = addDays_(today, -REG_CLOSE_DAYS).slice(0, 7), floor = '';
    rows.forEach(o => {                                                         // старі невиконані плани цього правила теж перевіряємо (місяць з коментаря)
      const m = isPlan_(o.e) && o.d.indexOf(REG_TAG + rule.name + ':') === 0 ? /: (\d\d)\.(\d{4})(?: · |$)/.exec(o.d) : null;   // і з вашим текстом після « · » (B-16)
      const pm = m ? m[2] + '-' + m[1] : '';
      if (pm && pm < ym && pm >= addDays_(today, -366).slice(0, 7)) ym = pm;
    });
    // версія 0.5.28: і місяць перед ними: його платежі дістаються йому, а не наступному плану («раніше, від зарплати» сягає до 45 днів назад)
    ym = prevYm_(ym);
    if (rule.from && rule.from.slice(0, 7) > ym) ym = rule.from.slice(0, 7);
    for (let k = 0; k < 16 && ym <= horizon.slice(0, 7); k++, ym = addDays_(lastDayOf_(ym), 1).slice(0, 7)) {
      const date = regDate_(rule, ym, today);
      if (!date || date > horizon) continue;
      const key = REG_TAG + rule.name + ': ' + ym.slice(5) + '.' + ym.slice(0, 4);
      const plan = planRow_(rows, key);                                            // план уже стоїть (дату могли перенести, коментар дописати)
      const near = x => Math.abs(dayDiff_(x, date)) <= REG_CLOSE_DAYS || (!!plan && Math.abs(dayDiff_(x, plan.key)) <= REG_CLOSE_DAYS);
      const end = plan ? plan.key : date, from = planEarly_(end, plan ? plan.ajKey : '');
      const early = x => !inc && x >= from && x < end && dayDiff_(x, end) >= -45;    // А (версія 39): раніше, у місяці плану чи від зарплати; надходження лише ±5 днів
      const nextDate = regDate_(rule, addDays_(lastDayOf_(ym), 1).slice(0, 7), today);   // версія 0.5.25 (B-48): запізнилась (план прострочено), але не біля дати наступного
      const late = o => !inc && !!plan && dayDiff_(o.key, plan.key) > REG_CLOSE_DAYS && dayDiff_(o.key, plan.key) <= PLAN_LATE &&
        !(nextDate && dayDiff_(nextDate, o.key) <= REG_CLOSE_DAYS) && Math.abs(Number(o.b) - Number(plan.b)) <= Number(plan.b) * PLAN_TOL + 0.005;
      const hasName = o => rule.name.length >= 3 && String(o.d).toLowerCase().indexOf(rule.name.toLowerCase()) >= 0;   // назва правила в коментарі
      const nearOther = o => rules.some(x => x !== rule && x.on && !x.budget && x.cat === rule.cat && (() => {   // це ±5 днів платіж іншого правила тієї ж категорії
        const d2 = regDate_(x, o.key.slice(0, 7), today);
        return !!d2 && Math.abs(dayDiff_(o.key, d2)) <= REG_CLOSE_DAYS && Math.abs(Number(o.b) - x.amt) <= x.amt * REG_TOL + 0.005;
      })());
      const part = o => o.d.indexOf(key + ' · ' + PART_MARK) === 0, anyPart = o => o.d.indexOf(' · ' + PART_MARK + ' · ') > 0 || / · частина$/.test(o.d);
      const amtOk = o => Math.abs(Number(o.b) - rule.amt) <= rule.amt * REG_TOL + 0.005;
      const payee = o => !!rule.bank && !!(o.bank && o.bank[0]) && (payeeSame_(rule.bank, String(o.bank[1] || '')) || payeeIn_(rule.bank, o.d));
      const not = o => notPlanOf_(o.d, key);                                        // версія 0.5.20: ви сказали, що ця операція не для цього плану
      const otherYm = o => { const y = regTagYm_(o.d, rule.name); return !!y && y !== ym; };   // версія 0.5.25 (B-48): тег іншого місяця: операція вже закрила його
      // версія 0.5.27 (B-64): покупка карткою, опис якої називає інше правило цієї ж категорії («Google» і план «Google»): не цей план, хоч сума й ближча
      const otherNamed = o => {
        if (!o.bank || !o.bank[0] || isTransfer_({ mcc: o.bank[3], description: o.bank[1] })) return false;
        const wds = planWords_(o.bank[1]);
        return wds.length > 0 && !planWordHits_(rule.name, wds) && rules.some(x => x !== rule && x.on && !x.budget && !x.debt && x.cat === rule.cat && planWordHits_(x.name, wds) > 0);
      };
      // версія 0.5.29 (B-74): план рідший за місячний (щокварталу, щороку), а отримувач цього факту платить щомісяця (його факт цієї категорії 20–70 днів тому):
      // це його звичайний платіж, а не оплата плану. Назва правила в коментарі чи «Назва в банку»: не заважає.
      const steady = o => rule.per !== REG_PER[0] && !!(o.bank && o.bank[0]) && !payee(o) && !hasName(o) && (() => {
        const k = payeeKey_(regRowPayee_(o));
        return !!k && facts.some(x => x !== o && x.c === rule.cat && x.bank && x.bank[0] && dayDiff_(o.key, x.key) >= STEADY_FROM && dayDiff_(o.key, x.key) <= STEADY_TO && payeeKey_(regRowPayee_(x)) === k);
      })();
      let hit = facts.find(o => !claimed[o.row] && !not(o) && !staleTag(o) && (o.d === key || (o.d.indexOf(key + ' · ') === 0 && !part(o))));   // « · …»: план закрила операція з банку
      let byCat = false;
      if (!hit) {
        hit = facts.find(o => !claimed[o.row] && !not(o) && !otherYm(o) && (!o.only || o.only === rule.name) && (o.c === rule.cat || o.only === rule.name) && (!regTaggedOther_(o.d, rule.name) || staleTag(o)) && !anyPart(o) && (
          (near(o.key) && (amtOk(o) || (o.d && o.d.indexOf(rule.name) >= 0) || (inc && !nearOther(o)))) || (early(o.key) && amtOk(o) && !nearOther(o)) || (early(o.key) && hasName(o)) || (late(o) && !nearOther(o)) ||
          ((near(o.key) || early(o.key)) && payee(o) && Number(o.b) >= rule.amt * (1 - REG_TOL) - 0.005 && Number(o.b) <= rule.amt * PAYEE_MAX + 0.005)) && !otherNamed(o) && !steady(o));
        byCat = !!hit;
      }
      const parts = facts.filter(o => !claimed[o.row] && part(o) && !not(o) && !staleTag(o));
      // версія 0.5.28 (B-38): решта платежів категорії у вікні місяця (до початку вікна наступного плану, не далі 31 дня від дати)
      const winEnd = nextDate ? [addDays_(planEarly_(nextDate, ''), -1), addDays_(end, REG_CLOSE_DAYS)].sort().pop() : addDays_(end, 31);
      const winFrom = floor > from ? floor : from;                                 // вікна сусідніх місяців не перетинаються
      const pool = !(anyPayee || canLearnAny) ? [] : facts.filter(o => !claimed[o.row] && parts.indexOf(o) < 0 && o.c === rule.cat && !o.only && !not(o) && !otherYm(o) && !anyPart(o) &&
        (!regTaggedOther_(o.d, rule.name) || staleTag(o)) && o.key >= winFrom && o.key <= winEnd && (o === hit || Number(o.b) <= rule.amt * (1 + REG_TOL) + 0.005));
      floor = addDays_(winEnd, 1);
      // позначки ще немає: вивчаємо її, коли цього місяця в один день є платежі категорії щонайменше двом різним отримувачам (газ, світло, вода за раз)
      const solo = anyPayee || learnedAny || (canLearnAny && regSession_(pool));
      if (solo && !anyPayee) { learnedAny = true; if (!st.learn) st.learn = REG_ANY; }
      const more = solo ? pool.filter(o => o !== hit) : [];
      const bits = parts.concat(more), got = round2_(bits.reduce((x, o) => x + (Number(o.b) || 0), 0));
      if (!hit && got > 0 && got >= rule.amt * (1 - (more.length ? REG_TOL : PLAN_TOL)) - 0.005) hit = bits[0];   // частинами сплачено (від 90 %; платежами категорії: від 75 %)
      if (hit) {
        claimed[hit.row] = true; bits.forEach(o => { claimed[o.row] = true; }); paid.push(key); st.paidYm = ym;
        // отримувача вчимо, лише коли він у цієї категорії один (0.5.28: газ не стає «Назвою в банку» комуналки)
        const one = () => { const k = payeeKey_(regRowPayee_(hit)); return !!k && !facts.some(o => o !== hit && o.c === rule.cat && o.bank && o.bank[0] && payeeKey_(regRowPayee_(o)) !== k); };
        if (byCat && !rule.bank && !st.learn && hit.bank && hit.bank[0] && (!alone || one())) st.learn = regRowPayee_(hit);
        const all = bits.indexOf(hit) >= 0 ? bits : bits.concat([hit]);              // версія 39: для «☑ план виконано» й «📏 План і факт»
        all.forEach(o => use(o, key));
        done.push({ key: key, rule: rule.i, plan: got > 0 ? round2_(rule.amt) : null, fact: round2_(all.reduce((x, o) => x + (Number(o.b) || 0), 0)),
          date: all.map(o => o.key).sort().pop() });
        continue;
      }
      bits.forEach(o => { claimed[o.row] = true; use(o, key); });
      // версія 0.5.28 (B-38): ваш «☑» на залишку після частин: місяць виконано тим, що сплачено (і коли скрипт уже дописав «✓ факт … · ваш ☑»);
      // платежів більше немає: знову просто ваш «☑» (для правила, чиї платежі складаються за категорією)
      const man = donePlan_(rows, key);
      if (man && (got > 0 || (solo && !!doneParse_(man.d)))) {
        paid.push(key); st.paidYm = ym;
        if (got > 0) done.push({ key: key, rule: rule.i, plan: round2_(rule.amt), fact: got, date: bits.map(o => o.key).sort().pop() });
        else hand.push(key);
        continue;
      }
      if (doneByHand_(rows, key)) { paid.push(key); st.paidYm = ym; continue; }   // версія 0.5.17: ви самі поставили «☑ план виконано»: місяць виконано
      const amt = got > 0 ? round2_(rule.amt - got) : round2_(rule.amt);         // Г: частину сплачено, план на залишок
      if (got > 0 && (plan || date >= today) && (!st.gotOf || date <= today)) {   // для «Стану»: останній місяць з частинами, що вже настав (чи найближчий); минулий лише з планом у журналі
        st.got = got; st.gotN = bits.length; st.gotOf = round2_(rule.amt); st.gotDate = plan ? plan.key : date;
      }
      if (got > 0 && more.length) partial.push({ key: key, got: got, n: bits.length, of: round2_(rule.amt) });
      if (date < today) {                                                        // минуле без факту: план (якщо був) лишається
        if (plan && plan.key >= today) {                                         // ви перенесли прострочений платіж на майбутнє: так і лишаємо
          const a = got > 0 ? amt : round2_(Number(plan.b) || rule.amt);
          want.push({ key: key, date: plan.key, amount: a, cat: rule.cat, who: rule.who, rule: rule.i });
          if (!st.next || plan.key < st.next) { st.next = plan.key; st.nextAmt = a; }
        } else if (plan && got > 0 && Math.abs(Number(plan.b) - amt) >= 0.005) {  // прострочений план після частини: сума на залишок
          want.push({ key: key, date: plan.key, amount: amt, cat: rule.cat, who: rule.who, rule: rule.i });
        } else if (!plan && !got) {                                               // версія 1.0.1 (B-58): «☑ · ✓ факт …», а такого факту вже немає: знову план, хоч дата й минула
          const lost = doneLost_(rows, facts, key);
          if (lost) want.push({ key: key, date: lost.key, amount: round2_(Number(lost.b) || rule.amt), cat: rule.cat, who: rule.who, rule: rule.i });
        }
        continue;
      }
      want.push({ key: key, date: date, amount: amt, cat: rule.cat, who: rule.who, rule: rule.i });
      if (!st.next || date < st.next) { st.next = date; st.nextAmt = amt; }
    }
    // версія 0.5.21 (B-17): сплачено саме цей місяць (не лише останній сплачений, коли наступний ви позначили «☑» наперед); наступний і за межею журналу
    st.paidNow = paid.indexOf(REG_TAG + rule.name + ': ' + today.slice(5, 7) + '.' + today.slice(0, 4)) >= 0;
    for (let m = addDays_(horizon, 1).slice(0, 7), k = 0; k < 13 && !st.next; k++, m = addDays_(lastDayOf_(m), 1).slice(0, 7)) {
      const d = regDate_(rule, m, today);
      if (d && d > horizon) { st.next = d; st.nextAmt = rule.amt; }
    }
  });
  rows.filter(o => isPlan_(o.e) && o.d.indexOf(REG_TAG) === 0 && o.key < today && paid.indexOf(o.d) < 0 && paid.indexOf(o.d.split(' · ')[0]) < 0).forEach(o => {
    const r = rules.find(x => o.d.indexOf(REG_TAG + x.name + ':') === 0);
    if (!r || !r.on || r.budget || (r.debt && (!!r.closed || state[r.i].left === 0)) || (!r.debt && r.from && o.key < r.from)) { paid.push(o.d); return; }   // правило видалено, вимкнено, борг закрито, план раніше за «З»: старий план теж геть
    if (!state[r.i].over || o.key < state[r.i].over) state[r.i].over = o.key;
  });
  return { want: want, paid: paid, state: state, done: done, hand: hand, part: partial, used: used };
}

/** Чиста функція: текст «Стану» (J) для правила. */
function regStateText_(rule, s, today, horizon, rows) {
  const dm = k => k.slice(8) + '.' + k.slice(5, 7);
  if (!rule.on) return rule.ex ? '💡 приклад, «ні»: ' + (rule.hint || 'поставте «так», і він стане планом') : 'вимкнено';
  if (rule.budget) return regBudgetText_(rule, rows, today);
  if (rule.debt && rule.closed) return '✓ закрито ' + (/^\d{4}-\d\d-\d\d$/.test(rule.closed) ? dm(rule.closed) + '.' + rule.closed.slice(0, 4) : rule.closed);
  if (rule.debt && s.left === 0 && rule.total > 0 && (s.bodyPaid || 0) > rule.total * 1.2 + 1)    // сплачено куди більше за суму: щось зайве з тегом
    return '⚠️ сплачено ' + money0_(s.paid) + ' при «Сумі всього» ' + money0_(rule.total) + ': перевірте в журналі рядки з «' + REG_TAG + rule.name + ':»';
  if (rule.debt && s.left === 0) return '✓ сплачено повністю' + (s.paid ? ' (' + money0_(s.paid) + ')' : '');
  const next = s.next ? 'наступний ' + dm(s.next) + (rule.debt && s.nextAmt ? ' · ' + money0_(s.nextAmt) : '') : '';
  const now = !!s.paidNow || s.paidYm === today.slice(0, 7);                // версія 0.5.21 (B-17): і коли наступний місяць уже сплачено наперед
  // версія 0.5.28 (B-38): частину місяця вже сплачено (платежі категорії складаються): скільки з плану
  const got = !rule.debt && s.got > 0 && s.gotOf > 0 ? 'сплачено ' + money0_(s.got) + ' з ' + money0_(s.gotOf) : '', gotOver = !!got && !!s.over && s.gotDate === s.over;
  return (s.over ? '⚠️ прострочено ' + dm(s.over) + (gotOver ? ' (' + got + ')' : '') + '; ' : '') + (got && !gotOver ? got + '; ' : '') +
    (now ? '✓ цього місяця сплачено' + (next ? '; ' : '') : '') +
    (next || (now ? '' : 'планів до ' + dm(horizon) + ' немає')) +
    (rule.debt ? (s.left === null || s.left === undefined ? ' · ⚠️ впишіть «Суму всього» (L)' : ' · лишилось ' + money0_(s.left) +
      (s.bank && s.bank.day ? ' (🏦 звірено ' + dm(s.bank.day) + ')' : '')) : '') +
    (rule.cash ? ' · тіло й відсотки за ' + rule.cash + ' дн.' + (rule.fee > 0 ? '' : ' (відсотки, M, впише перше списання банку)') + '; не погасите: строк сам перейде далі' : '') +
    (rule.est ? ' · ' + LOAN_EST_STATE : '');
}

/** Рядок з назвою, але без категорії чи суми: підказка в «Стані». */
function regBadText_(r) {
  if (!String(r[0]).trim()) return '';
  if (String(r[0]).trim() === GRACE_RULE && !(Number(r[2]) > 0)) return '✓ боргу на грейсі немає: комісії не буде (суму ставить скрипт)';
  if (!(Number(r[2]) > 0) && regKind_(r[10]) === RK.inst && (LOAN_RE.test(String(r[13] || '')) || LOAN_RE.test(String(r[0]))))
    return '⚠️ впишіть платіж (C), день (D) і скільки всього віддати з комісією (L): Mono → «Кредити»';
  if (!(Number(r[2]) > 0)) return '⚠️ впишіть суму (C)';
  if (!String(r[1]).trim()) return '⚠️ оберіть категорію (B)';
  return '';
}

/** Порожні клітинки, які заповнює скрипт: категорія за видом (B), комісія 0 для частинами (M). → скільки записано */
function regDefaults_(ss) {
  const sh = ss.getSheetByName(REG_SHEET);
  if (!sh || !regIsX_(sh)) return 0;
  const n = REG_LAST - REG_FIRST + 1, v = sh.getRange(REG_FIRST, 1, n, REG_IN_N).getValues();
  let k = 0;
  v.forEach((r, i) => {
    if (!String(r[0]).trim()) return;
    const kind = regKind_(r[10]);
    if (!String(r[1]).trim() && REG_KIND_CAT[kind]) { sh.getRange(REG_FIRST + i, 2).setValue(REG_KIND_CAT[kind]); k++; }
    if (kind === RK.parts && (r[12] === '' || r[12] === null || Number(r[12]) !== 0)) { sh.getRange(REG_FIRST + i, 13).setValue(0); k++; }
  });
  return k;
}

/**
 * Зарплата для бюджетного місяця «від зарплати до зарплати»: найбільше увімкнене щомісячне надходження «мої» (категорія «Довідника»
 * з типом «Надходження» і «Мої гроші: надходження»; не борг і не бюджет, «До» ще не минуло). → правило або null
 */
function regSalary_(ss, rules) { return regSalaries_(ss, rules)[0] || null; }
/** Усі такі надходження, від найбільшого. */
function regSalaries_(ss, rules) {
  const d = ss.getSheetByName(DICT_SHEET), mine = {}, today = todayKey_(ss);
  if (d) d.getRange(D_FIRST, 1, D_LAST - D_FIRST + 1, 5).getValues().forEach(r => {
    if (String(r[0]).trim()) mine[String(r[0]).trim()] = String(r[1]).trim() === T_IN && String(r[4]).trim() === MINE_IN;
  });
  return (rules || regList_(ss)).filter(r => r.on && !r.debt && !r.budget && r.per === REG_PER[0] && mine[r.cat] && (!r.to || r.to >= today))
    .sort((a, b) => b.amt - a.amt || a.i - b.i);
}
const REG_SALARY_SHARE = 0.5;                                        // надходження від половини зарплати й більше: це вона (D5)

/**
 * «Налаштування» B5 (день зарплати), C5 (звідки), D5 (від якої суми надходження вважається зарплатою) з «Регулярних». Питати не треба:
 * зарплата 25-го, значить бюджетний місяць з 25-го до 25-го. Зарплати там немає: B5 лишається ваш, D5 порожньо (як до версії 30). → чи змінено
 */
function regBdaySync_(ss, rules) {
  const set = ss.getSheetByName(SETTINGS_SHEET);
  if (!set) return false;
  const all = regSalaries_(ss, rules), s = all[0] || null, cur = set.getRange('B5:E5').getValues()[0];
  // E5 (версія 34): категорія зарплати, якщо всі зарплати (від суми D5) однієї категорії; новий період «моїх» відкриває лише вона
  const min = s ? Math.round(s.amt * REG_SALARY_SHARE) : 0, cats = all.filter(r => r.amt >= min).map(r => r.cat).filter((c, i, a) => a.indexOf(c) === i);
  const want = s ? [s.day, 'сам з «' + PAY_SHEET + '»: «' + s.name + '» ' + s.day + '-го (прийшла до ' + REG_EARLY + ' днів раніше: теж рахується); D5: від цієї суми ' +
    'надходження вважається зарплатою, E5: її категорія; кожна зарплата починає новий період «моїх»', min, cats.length === 1 ? cats[0] : ''] :
    [cur[0] === '' || cur[0] === null ? 25 : cur[0], 'зарплати на «' + PAY_SHEET + '» немає: день тут вручну (або додайте її там, «Дохід щомісяця», і день стане сам)', '', ''];
  if (String(cur[0]) === String(want[0]) && String(cur[1]) === want[1] && String(cur[2]) === String(want[2]) && String(cur[3]) === String(want[3])) return false;
  set.getRange('B5:E5').setValues([want]);
  set.getRange('C5').setFontColor('#5f6368').setWrap(false);
  set.getRange('D5').setNumberFormat('#,##0');
  return true;
}

/** Плани з «Регулярних» у журналі, колонка «Стан» і колонки боргу (Q…U), бюджети в «Довідник», день зарплати. Спершу порядок рядків і кольори. → { added, updated, removed } */
function regPlansSync_(ss) {
  const sh = ss.getSheetByName(REG_SHEET);
  if (!ss.getSheetByName(JOURNAL) || !sh) return { added: 0, updated: 0, removed: 0 };
  REG_SHAPE_ = null;
  const x = regIsX_(sh);
  REG_SHAPE_ = { x: x };
  REG_SHAPE_.flex = regHasFlex_(sh);
  try { return regPlansSyncDo_(ss, sh); } finally { REG_SHAPE_ = null; }
}

function regPlansSyncDo_(ss, sh) {
  const st = { added: 0, updated: 0, removed: 0 };
  const x30 = regIsX_(sh);
  try { regRowsFix_(ss, sh); } catch (e) { /* вставлений рядок: наступного разу */ }
  try { regWaitSync_(ss, sh); } catch (e) { /* покупки частинами, що чекають місця: наступного разу */ }
  try { regOrder_(ss); regDefaults_(ss); regColors_(ss); } catch (e) { /* порядок і кольори наведе наступне оновлення */ }
  let grace = '';
  try { grace = graceRuleSync_(ss); } catch (e) { /* комісія за грейс: наступного разу */ }
  const today = todayKey_(ss), rules = regList_(ss), types = catTypes_(ss), rows = readJournal_(ss);
  const horizon = lastDayOf_(addDays_(lastDayOf_(today.slice(0, 7)), 1).slice(0, 7));
  try { regBdaySync_(ss, rules); } catch (e) { /* день зарплати: наступного разу */ }
  perfLap_('reg.prep');
  try { regRevertSync_(ss, rows, rules); } catch (e) { /* повернуті вами плани: наступного разу */ }
  const w = regWanted_(rules, rows, today, horizon, types);
  try { regDoneSync_(ss, rows, w); } catch (e) { /* «☑ план виконано»: наступного разу */ }
  try { paceCoverSync_(ss, rows, w, rules, types, today); } catch (e) { /* темп «як зараз»: наступного разу */ }
  perfLap_('reg.want');
  try { waitSync_(ss, rows, rules, types, today); } catch (e) { /* «⏳ чекаємо»: наступного разу */ }   // версія 0.9.0 (48_Forecast.gs)
  const r = tagPlansSync_(ss, REG_TAG, w.want, rows, w.paid, { keep: REG_KEEP_PROP });   // версія 0.5.21 (B-16): ваші сума й дата плану лишаються
  perfLap_('reg.plans');
  try { pfSync_(ss, rows, today); } catch (e) { /* «📏 План і факт»: наступного разу */ }
  perfLap_('reg.pf');
  // версія 0.5.24: «Стан» і колонки боргів пишуться, лише коли змінились (читаємо їх разом з A…C одним читанням)
  const n = REG_LAST - REG_FIRST + 1, pc = colNum_(RC.paid), raw = sh.getRange(REG_FIRST, 1, n, x30 ? pc + 4 : 10).getValues(), col = [], ext = [];
  for (let i = 0; i < n; i++) {
    const rule = rules.find(x => x.i === i), s = rule && w.state[i];
    col.push([rule ? regStateText_(rule, s, today, horizon, rows) : regBadText_(raw[i])]);
    ext.push(rule && rule.debt && rule.on ? regDebtCells_(rule, s) : (!rule && x30 && regLoanBlankCells_(raw[i])) || ['', '', '', '', '']);   // версія 0.5.27 (B-62): позика ще без платежу
  }
  if (bandOf_(col, raw.map(r => [r[9]]))) sh.getRange(REG_FIRST, 10, n, 1).setValues(col);
  if (x30) {
    if (bandOf_(ext, raw.map(r => r.slice(pc - 1, pc + 4)))) sh.getRange(REG_FIRST, pc, n, 5).setValues(ext);
    try { regBankNotes_(sh, rules, w.state, ss.getSpreadsheetTimeZone()); regBankClean_(sh); } catch (e) { /* примітки звірки: наступного разу */ }
    rules.forEach(x => {                                                // версія 0.5.27 (B-61): «Кредит готівкою»: «День» (D) показує день нинішнього строку
      const s = w.state[x.i], day = x.cash && x.on && s && s.next ? Number(s.next.slice(8, 10)) : 0;
      if (day && Number(raw[x.i][3]) !== day) sh.getRange(REG_FIRST + x.i, 4).setValue(day);
    });
    let payIdx = null;
    const regsN = {};
    rules.forEach(x => { if (x.on && !x.budget && !regsN[x.name]) regsN[x.name] = { bank: x.bank }; });
    rules.forEach(x => {                                                // Б: отримувач з факту, що закрив план за категорією, у «Назву в банку»
      const s = w.state[x.i];
      if (!(s && s.learn && !x.bank && !x.debt)) return;
      if (s.learn === REG_ANY) { sh.getRange(REG_FIRST + x.i, colNum_(RC.bank)).setValue(REG_ANY); return; }   // версія 0.5.28 (B-38): платежі категорії складаються
      payIdx = payIdx || payeeIndex_(rows);                             // версія 0.5.27 (B-63): людину, якій платите й за інше, не запам'ятовуємо
      if (payeeShared_(payeeUsesIdx_(payIdx, '', s.learn, types[x.cat] === T_IN ? 1 : -1), regsN, x.name, x.cat, s.learn, 1)) return;
      sh.getRange(REG_FIRST + x.i, colNum_(RC.bank)).setValue(s.learn);
      if (regsN[x.name]) regsN[x.name].bank = s.learn;
    });
    try { regStyleRows_(ss, null, null, true); regBudgetsSync_(ss, rules, today); } catch (e) { /* бюджети: наступного разу */ }
  }
  perfLap_('reg.state');
  // версія 35: бюджети на місяць тижневими планами, потім порада, що перенести (журнал читаємо знову лише після змін)
  let cur = r.added || r.updated || r.removed ? null : rows;
  try { const b = budPlansSync_(ss, rules, cur || (cur = readJournal_(ss)), today, horizon); if (b.added || b.updated || b.removed) cur = null; r.budgets = b; } catch (e) { /* наступного разу */ }
  perfLap_('reg.bud');
  try { forecastAdviceSync_(ss, rules, cur || (cur = readJournal_(ss)), today); } catch (e) { /* наступного разу */ }
  try { planHintsSync_(ss, rules, cur || (cur = readJournal_(ss)), today, types, w.part, w.used); } catch (e) { /* підказки: наступного разу */ }
  try { importHintsClean_(ss, cur || (cur = readJournal_(ss))); } catch (e) { /* підказки імпорту: наступного разу */ }
  try { reasonsSync_(ss, cur || readJournal_(ss)); } catch (e) { /* причини «з ліміту»: наступного разу */ }
  perfLap_('reg.hints');
  try { const wk = workPlans_(ss, cur || (cur = readJournal_(ss)), today); if (wk && wk.dirty) cur = null; } catch (e) { /* «💼 Робота»: наступного разу */ }   // версія 0.9.1 (55_Work.gs)
  // версія 0.7.0: дата мети (53_Goal.gs): з тими самими правилами й планами; журнал читаємо знову, лише якщо його щойно міняли
  try { goalSync_(ss, { rules: rules, w: w, rows: cur || (cur = readJournal_(ss)), today: today, types: types, loans: raw.filter((x, i) => x30 && !rules.some(y => y.i === i) && !!regLoanBlankCells_(x)).map(x => String(x[0]).trim()) }); } catch (e) { /* мета: наступного разу */ }
  try { if (!modOn_('goal')) workDraw_(ss, cur || (cur = readJournal_(ss)), today, null, null); } catch (e) { /* «💼 Робота»: наступного разу */ }
  try { payDraw_(ss, { rules: rules, state: w.state, rows: cur || (cur = readJournal_(ss)), today: today, types: types }); } catch (e) { /* «💳 Платежі»: наступного разу */ }
  perfLap_('reg.goal');
  PropertiesService.getDocumentProperties().setProperties({ reg_day: today, reg_t: String(Date.now()) });
  // версія 1.1.0: покупка чекає місця, а закрите щойно його звільнило: рядок їй дасть найближчий запуск (regWaitSync_)
  try { if (partsWait_().length && regArchive_(ss, today).length) PropertiesService.getDocumentProperties().setProperty('reg_edit', String(Date.now() + 60000)); } catch (e) { /* наступного разу */ }
  r.grace = grace;
  return r;
}

/** З mbsTick: раз на день або після правок у журналі чи «Регулярних» (reg_edit пише onEdit). */
function regIfDue_(ss) {
  if (!ss.getSheetByName(REG_SHEET)) return null;
  const dp = PropertiesService.getDocumentProperties();
  const edit = Math.max(Number(dp.getProperty('lastEdit') || 0), Number(dp.getProperty('reg_edit') || 0));
  if (dp.getProperty('reg_day') === todayKey_(ss) && edit < Number(dp.getProperty('reg_t') || 0)) return null;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return null;
  try { return regPlansSync_(ss); } finally { lock.releaseLock(); }
}

/**
 * Версія 39: виконані плани лишаються в журналі. Місяць сплачено, а план ще стоїть: «☑ план виконано», B сума плану (частинами: повна),
 * D «[Регулярний] Назва: мм.рррр · ✓ факт дд.мм.рррр · сума» (факт разом з частинами). Уже виконаний: факт оновлюється. Місяць знову не сплачено
 * (факт видалили чи дали іншу категорію): рядок знову план, але лише закритий скриптом (ваш «☑ план виконано» лишається). rows міняє на місці, щоб tagPlansSync_ бачив нові статуси. → скільки змінено
 */
function regDoneSync_(ss, rows, w) {
  const sh = ss.getSheetByName(JOURNAL), z = colNum_(JC.bankDesc), of = (o, key) => o.d === key || o.d.indexOf(key + ' · ') === 0;
  const hand = o => isDone_(o.e) && (o.d.indexOf(' · ' + HAND_MARK) > 0 || !doneParse_(o.d));   // версія 0.5.20: ваш «☑» (запам'ятовуємо й після факту)
  let n = 0;
  (w.done || []).forEach(x => {
    if (!x.date) return;
    const live = o => o.e === STATUS_REG || o.e === STATUS_WAIT, r = rows.find(o => live(o) && o.d === x.key) || rows.find(o => live(o) && of(o, x.key) && !doneParse_(o.d)) ||
      rows.find(o => isDone_(o.e) && of(o, x.key));
    if (!r) return;
    const tail = planTail_(r.d, x.key);                                   // версія 0.5.21 (B-16): ваш дописаний текст лишається й у виконаному
    // сума плану з правила лише тому рядку, що досі був планом чи вашим «☑» на залишку: уже виконаний місяць своєї суми не міняє, коли ви змінили суму правила
    const keep = isDone_(r.e) && !!doneParse_(r.d);
    const note = doneNote_(x.key, x.date, x.fact) + (tail ? ' · ' + tail : '') + (hand(r) ? ' · ' + HAND_MARK : ''), b = x.plan !== null && x.plan !== undefined && !keep ? x.plan : Number(r.b);
    if (isDone_(r.e) && r.d === note && Math.abs(Number(r.b) - b) < 0.005) return;
    sh.getRange(r.row, 2).setValue(b);
    sh.getRange(r.row, 4, 1, 2).setValues([[note, STATUS_DONE]]);
    if ([PLAN_HINT, PLAN_PART].some(h => String(r.bank && r.bank[1] || '').indexOf(h) === 0)) sh.getRange(r.row, z).setValue('');
    r.e = STATUS_DONE; r.d = note; r.b = b; r.m = J_DONE_M; n++;
  });
  (w.hand || []).forEach(key => {                                         // версія 0.5.25 (B-43): ваш «☑» без факту, який до нього дописували: лишається ваш «☑»
    const c = rows.find(o => isDone_(o.e) && of(o, key) && !!doneParse_(o.d) && o.d.indexOf(' · ' + HAND_MARK) > 0);
    if (!c) return;
    const tail = planTail_(c.d, key); c.d = key + (tail ? ' · ' + tail : '');
    sh.getRange(c.row, 4).setValue(c.d); n++;
  });
  w.want.forEach(x => {                                                   // план знову потрібен, а стоїть «виконаним»: назад у план
    if (rows.some(o => isPlan_(o.e) && of(o, x.key))) return;
    const c = rows.find(o => isDone_(o.e) && of(o, x.key) && !!doneParse_(o.d));   // лише закритий скриптом (є «✓ факт …»); ваш «☑ план виконано» не чіпаємо
    if (!c) return;
    const tail = planTail_(c.d, x.key), back = x.key + (tail ? ' · ' + tail : '');
    if (c.d.indexOf(' · ' + HAND_MARK) > 0) { sh.getRange(c.row, 4).setValue(back); c.d = back; n++; return; }   // був ваш «☑»: знову ваш, не план
    c.e = x.wait ? STATUS_WAIT : STATUS_REG; c.d = back; c.m = x.wait ? J_DONE_M : 1; n++;
    sh.getRange(c.row, 4, 1, 2).setValues([[back, c.e]]);
  });
  return n;
}

const NOT_PLAN = '🚫 не план';
/** Чиста функція (версія 0.5.20): позначка в коментарі операції «це не для плану Назва: мм.рррр» (ви повернули план, який вона закрила). */
function notPlanMark_(key) { return NOT_PLAN + ' «' + String(key).slice(REG_TAG.length) + '»'; }
/** Чиста функція: у коментарі є позначка «не для цього плану». */
function notPlanOf_(d, key) { return String(d || '').indexOf(notPlanMark_(key)) >= 0; }

/**
 * Версія 0.5.20 (B-03): сірий «☑ план виконано», який закрив скрипт, ви повернули в «🔁 план регулярний» чи «план»: «це не той факт».
 * План знову синій (коментар: лише ключ плану), операцію з банку, що його закрила, відв'язуємо: без тегу плану й категорії (чернетка: оберіть
 * категорію) і з позначкою «🚫 не план «Назва: мм.рррр»», тож ні імпорт, ні синхронізація її до цього плану не прив'яжуть; «разом з»: обидва
 * рядки знову одним (сума банку), обидва плани з позначкою. Те саме, якщо ви ще й стерли «✓ факт …» з коментаря, а операція з тегом плану
 * й його категорією лишилась. Факт без тегу (ваш рядок тієї ж категорії, дата й сума з «✓ факт …»): лише позначка. Усе на «Банк».
 * rows міняє на місці. → скільки планів повернуто
 */
function regRevertSync_(ss, rows, rules) {
  const sh = ss.getSheetByName(JOURNAL), byName = {}, today = todayKey_(ss), log = [], keyRe = /^\[Регулярний\] (.+): \d\d\.\d{4}$/;
  if (!sh) return 0;
  rules.forEach(r => { if (!byName[r.name]) byName[r.name] = r; });
  const put = (o, vals) => {                                               // { b, c, d, e }: лише змінене
    if (vals.b !== undefined && vals.b !== o.b) { sh.getRange(o.row, 2).setValue(vals.b); o.b = vals.b; }
    if (vals.c !== undefined && vals.c !== o.c) { sh.getRange(o.row, 3).setValue(vals.c); o.c = vals.c; }
    if (vals.d !== undefined && vals.d !== o.d) { sh.getRange(o.row, 4).setValue(vals.d); o.d = vals.d; }
    if (vals.e !== undefined && vals.e !== o.e) { sh.getRange(o.row, 5).setValue(vals.e); o.e = vals.e; }
  };
  const tagOf = o => String(o.d).split(' · ')[0];
  const strip = (d, key) => {                                              // коментар операції без тегу плану й «разом з …»
    let x = String(d);
    if (x.indexOf(key + ' · ') === 0) x = x.slice(key.length + 3);
    return x.replace(new RegExp('^' + BOTH_MARK + ' «[^»]*»(?: · |$)'), '');
  };
  let n = 0;
  rows.forEach(p => {
    if (p.blank || !isPlan_(p.e) || String(p.d).indexOf(REG_TAG) !== 0) return;
    const dp = doneParse_(p.d), key = dp ? dp.key : String(p.d), m = keyRe.exec(key);
    if (!m) return;
    const rule = byName[m[1]];
    const tagged = rows.filter(o => !o.blank && o.row !== p.row && o.bank && o.bank[0] && !isPlan_(o.e) && !isDone_(o.e) &&
      String(o.d).indexOf(key + ' · ') === 0 && String(o.d).indexOf(key + ' · ' + PART_MARK) !== 0);
    if (!dp && !(rule && !rule.debt && tagged.some(o => o.c === rule.cat && !notPlanOf_(o.d, key)))) return;   // лише ключ: коли операція з тегом і категорією плану лишилась
    tagged.forEach(o => {
      if (o.blank) return;
      const id = String(o.bank[0]), base = id.slice(-TWIN_ID.length) === TWIN_ID ? id.slice(0, -TWIN_ID.length) : id;
      const one = rows.find(x => !x.blank && x.bank && String(x.bank[0]) === base), two = rows.find(x => !x.blank && x.bank && String(x.bank[0]) === base + TWIN_ID);
      if (one && two) {                                                    // «разом з»: знову один рядок на всю суму банку
        const k1 = tagOf(one), k2 = tagOf(two), note = [strip(one.d, k1), notPlanMark_(k1), notPlanMark_(k2)].filter(Boolean).join(' · ');
        put(one, { b: round2_(Math.abs(Number(one.bank[2]) || 0)), c: '', d: note, e: STATUS_DRAFT });
        log.push(['', two.key, two.b, String(two.d).slice(0, 80), '', '', '', '', 'рядок журналу прибрано: другий рядок переказу «' + BOTH_MARK + '», ви повернули план «' +
          m[1] + '» (переказ знову одним рядком ' + one.row + ')', two.row, two.acct || '']);
        sh.getRange(two.row, 1, 1, J_INPUT_N).setValues([['', '', '', '', '', '', '', '']]);
        sh.getRange(two.row, colNum_(JC.bankId), 1, J_MOVE_N).setValues([emptyBank_().concat(['', ''])]);
        Object.assign(two, { blank: true, b: '', c: '', d: '', e: '', bank: emptyBank_() });
        log.push([base, one.key, Number(one.bank[2]) || '', String(one.bank[1] || ''), '', '', '', '', '🚫 не для плану «' + m[1] + '» (ви повернули план): знову одним рядком, оберіть категорію', one.row, one.acct || '']);
      } else {
        put(o, { c: '', d: [strip(o.d, key), notPlanMark_(key)].filter(Boolean).join(' · '), e: STATUS_DRAFT });
        log.push([id, o.key, Number(o.bank[2]) || '', String(o.bank[1] || ''), '', '', '', '', '🚫 не для плану «' + m[1] + '» (ви повернули план): оберіть категорію', o.row, o.acct || '']);
      }
    });
    if (dp && !tagged.length && rule) {                                    // план закрив ваш рядок тієї ж категорії (без тегу): лише позначка
      const f = rows.find(o => regFact_(o, today) && o.c === rule.cat && o.key === dp.date && Math.abs(Number(o.b) - Math.abs(dp.fact)) < 0.005 && !notPlanOf_(o.d, key));
      if (f) put(f, { d: [f.d, notPlanMark_(key)].filter(Boolean).join(' · ') });
    }
    const tail = planTail_(p.d, key);                                     // версія 0.5.21 (B-16): ваш дописаний текст лишається
    put(p, { d: key + (tail ? ' · ' + tail : '') });
    log.push(['', p.key, p.b, key, '', '', '', '', '↩ ви повернули план «' + m[1] + '»: знову план', p.row, '']);
    n++;
  });
  if (log.length) { try { bankLogAdd_(ss, log); } catch (e) { /* журнал «Банк»: не критично */ } }
  return n;
}

/**
 * Чиста функція (версія 0.5.17): рядок, якому ви самі поставили «☑ план виконано» (коментар плану без «✓ факт …» від скрипта).
 * Такий план виконано, поки ви не зміните статус: не стає планом знову, не дублюється, борг зменшує на свою суму. → рядок або undefined
 */
function doneByHand_(rows, key) {
  return rows.find(o => isDone_(o.e) && !!o.key && (o.d === key || o.d.indexOf(key + ' · ') === 0) && !doneParse_(o.d));
}

/**
 * Чиста функція (версія 1.0.1, B-58): рядок «☑ план виконано», який закрив скрипт («✓ факт …»), а такого факту в журналі вже немає: операцію видалили чи дали
 * їй іншу категорію. Факт на місці, якщо є операція з тегом цього плану, або тієї ж категорії того самого дня, або та сама сума цієї категорії поруч
 * (±5 днів). Ваш «☑»: ніколи. facts: регулярні факти журналу. → рядок або undefined
 */
function doneLost_(rows, facts, key) {
  const of = d => d === key || String(d).indexOf(key + ' · ') === 0, o = rows.find(x => isDone_(x.e) && !!x.key && of(x.d) && String(x.d).indexOf(' · ' + HAND_MARK) < 0 && !!doneParse_(x.d)), p = o && doneParse_(o.d);
  if (!p) return undefined;
  return facts.some(f => of(f.d) || (f.c === o.c && (f.key === p.date || (Math.abs(dayDiff_(f.key, p.date)) <= REG_CLOSE_DAYS && Math.abs(Number(f.b) - Math.abs(p.fact)) < 1)))) ? undefined : o;
}

/**
 * Чиста функція (Е, версія 0.5.15): підказка «схоже, вже сплачено» для планів «Регулярних», яких ще не закрито: операція з банку без категорії,
 * «↔ переказ» чи «між своїми» того ж напряму з місяця плану (planEarly_) до дати плану +5 днів, сума ±25 % чи відомий отримувач.
 * Версія 0.5.21 (B-31, B-18): одна операція лише на одному плані (пари від найкращої: відомий отримувач, точніша сума, ближча дата);
 * раніше ніж за 5 днів до дати плану лише та сама сума (±1 %) чи відомий отримувач; банки, депозит і перекидання для грейсу не кандидати.
 * → [{ row, text }]
 */
function planHints_(rules, rows, today, types, used) {
  const by = {}, out = [], busy = {};
  (used || []).forEach(u => { if (u && typeof u.row === 'number') busy[u.row] = 1; });
  rules.forEach(r => { if (r.on && !r.debt && !r.budget && !by[r.name]) by[r.name] = r; });
  const bankRow = o => !o.blank && o.key && o.bank && o.bank[0] && Number(o.bank[2]) && !isPlan_(o.e) && !isDone_(o.e) && o.d.indexOf(REG_TAG) !== 0 && o.d.indexOf(DEBT_TAG) !== 0 &&
    !saveOf_(o.bank[1]) && o.d.indexOf(GRACE_MARK) < 0;
  const cands = rows.filter(o => bankRow(o) && (o.c === '' || o.c === CAT_TRANSFER || o.c === CAT_OWN_MOVE));
  // версія 0.5.29 (B-53): факт з банку в іншій категорії того ж типу на ту саму суму поруч за датою: план сам його не візьме (категорія інша), тож кажемо про це
  const sames = rows.filter(o => bankRow(o) && !busy[o.row] && !looseCat_(o.c) && o.c !== CAT_OWN_MOVE && o.c !== CAT_FEE && (o.e === STATUS_FACT || o.e === STATUS_DRAFT));
  if (!cands.length && !sames.length) return out;
  // кому досі платили за правило (операції з його тегом): іншому названому отримувачу його план не підказуємо (B-49)
  const paid = {};
  rows.forEach(o => { if (!o.bank || !o.bank[0] || isPlan_(o.e) || isDone_(o.e)) return; const nm = planRuleOf_(o.d), k = nm ? payeeKey_(o.bank[1]) : ''; if (k) (paid[nm] = paid[nm] || []).push(k); });
  const pairs = [];
  rows.forEach(p => {
    if (!isPlan_(p.e) || p.d.indexOf(REG_TAG) !== 0 || !p.key || p.key < addDays_(today, -31) || (p.bank && p.bank[0])) return;
    const rule = by[planRuleOf_(p.d)], plan = Number(p.b) || 0, type = (types || {})[p.c];
    if (!rule || plan <= 0) return;
    const inc = type === T_IN, e0 = inc ? p.key : planEarly_(p.key, p.ajKey);     // надходження: лише ±5 днів
    const from = e0 < addDays_(p.key, -PLAN_DAYS) ? e0 : addDays_(p.key, -PLAN_DAYS), to = addDays_(p.key, PLAN_DAYS);
    const any = regAny_(rule.bank), bank = any ? '' : rule.bank, was = paid[rule.name] || [];
    cands.forEach(o => {
      const a = Number(o.bank[2]);
      if ((a > 0) !== inc || o.key < from || o.key > to || notPlanOf_(o.d, p.d.split(' · ')[0])) return;
      const pay = !!bank && (payeeSame_(bank, String(o.bank[1] || '')) || payeeIn_(bank, o.d)), diff = Math.abs(Math.abs(a) - plan) / plan;
      const dd = dayDiff_(o.key, p.key);
      // версія 0.5.29 (B-49): ±10 % (було ±25 %); переказ на свою картку: лише план накопичень; та сама сумісність «хто що закриває», що й в імпорті (planFit_);
      // план знає свого отримувача чи досі його платили іншому: інший названий отримувач не підказка
      if (!pay && (diff > PLAN_TOL + 1e-9 || (dd < -PLAN_DAYS && diff > PLAN_EXACT + 1e-9))) return;
      const own = o.c === CAT_OWN_MOVE || ownText_(o.bank[1]), k = payeeKey_(o.bank[1]);
      if (own && SAVE_PLAN_TYPES.indexOf(type) < 0) return;
      const transfer = isTransfer_({ mcc: o.bank[3], description: o.bank[1] }) || FIN_MCC.indexOf(Number(o.bank[3])) >= 0;
      if (!planFit_({ bank: bank, debt: false, kind: rule.kind }, type, { cat: '', transfer: transfer, named: !!k, save: false, own: own }, pay)) return;
      if (!pay && k && (bank || (was.length && !was.some(x => x === k || (Math.min(x.length, k.length) >= 4 && (x.indexOf(k) >= 0 || k.indexOf(x) >= 0)))))) return;
      pairs.push({ sc: (pay ? 0 : 10) + diff + Math.abs(dd) / 100, p: p, o: o, a: Math.abs(a) });
    });
    if (inc) return;
    sames.forEach(o => {
      const a = Number(o.bank[2]), dd = dayDiff_(o.key, p.key);
      if (a > 0 || o.c === p.c || (types || {})[o.c] !== type || Math.abs(dd) > PLAN_DAYS || Math.abs(Math.abs(a) - plan) > Math.max(0.005, plan * PLAN_EXACT) + 1e-9 ||
        notPlanOf_(o.d, p.d.split(' · ')[0])) return;
      pairs.push({ sc: 20 + Math.abs(dd) / 100, p: p, o: o, a: Math.abs(a), same: true });
    });
  });
  const usedP = {}, usedO = {};
  pairs.sort((x, y) => x.sc - y.sc || x.p.row - y.p.row || x.o.row - y.o.row).forEach(x => {
    if (usedP[x.p.row] || usedO[x.o.row]) return;
    usedP[x.p.row] = 1; usedO[x.o.row] = 1;
    const what = dd_(x.o.key) + ' ' + money0_(x.a) + ' «' + String(x.o.bank[1] || '').slice(0, 32) + '»';
    out.push({ row: x.p.row, text: PLAN_HINT + what + (x.same ? ' у категорії «' + x.o.c + '»: якщо це він, поставте тут «' + STATUS_DONE + '»; щоб закривався сам, зробіть категорію правила на «' +
      REG_SHEET + '» такою самою' : ': оберіть там категорію «' + x.p.c + '», і план закриється') });
  });
  return out;
}

/**
 * Версія 0.5.20 (B-04): підказка імпорту в коментарі операції («💡 схоже на план …: оберіть категорію …», «💡 підходить до двох планів …»)
 * зникає, щойно операція отримала категорію (ваш вибір її вже розв'язав). → скільки змінено
 */
function importHintsClean_(ss, rows) {
  const sh = ss.getSheetByName(JOURNAL), z = colNum_(JC.note);
  let n = 0;
  rows.forEach(o => {
    if (o.blank || !o.bank || !o.bank[0] || looseCat_(o.c) || isPlan_(o.e) || String(o.d).indexOf('💡') < 0) return;
    const d = String(o.d).split(' · ').filter(x => !(x.indexOf('💡 ') === 0 && x.indexOf('оберіть категорію') > 0)).join(' · ');
    if (d === o.d) return;
    sh.getRange(o.row, z).setValue(d); o.d = d; n++;
  });
  return n;
}

/** Чиста функція (версія 0.5.28, B-38): підказка плану, частину якого вже сплачено платежами категорії. x: { got, n, of }; late: дата плану минула. */
function planPartText_(x, late) {
  return PLAN_PART + 'сплачено ' + money0_(x.got) + ' з ' + money0_(x.of) + ' (' + x.n + ' ' + regPays_(x.n) + ')' + (late ? ': це все за місяць? «' + STATUS_DONE + '»' : '');
}

/**
 * Підказки в журналі: у службовій колонці «Опис банку» (Z) рядка плану (її показує «Прогноз», K); стара підказка, якої вже немає, зникає.
 * part (версія 0.5.28): плани, частину яких сплачено платежами категорії (regWanted_): «◔ сплачено … з …». → скільки змінено
 */
function planHintsSync_(ss, rules, rows, today, types, part, used) {
  const sh = ss.getSheetByName(JOURNAL), z = colNum_(JC.bankDesc), want = {};
  if (!sh) return 0;
  planHints_(rules, rows, today, types, used).forEach(h => { want[h.row] = h.text; });
  (part || []).forEach(x => { const p = planRow_(rows, x.key); if (p) want[p.row] = planPartText_(x, p.key < today); });   // певніше за «схоже, вже сплачено»
  const keep = jsonProp_(PropertiesService.getDocumentProperties(), REG_KEEP_PROP) || {};
  let n = 0;
  rows.forEach(o => {
    if (o.bank && o.bank[0]) return;                                   // рядок з банку: Z його
    const cur = String(o.bank && o.bank[1] || ''), w = isPlan_(o.e) ? want[o.row] || planOwnHint_(o, keep) : '';
    if (cur === w || (!w && cur.indexOf(PLAN_HINT) !== 0 && cur.indexOf(PLAN_OWN) !== 0 && cur.indexOf(PLAN_PART) !== 0)) return;
    sh.getRange(o.row, z).setValue(w); n++;
  });
  return n;
}

/**
 * Чиста функція (версія 0.5.21, B-16): синій план «Регулярних», у якому ви змінили суму чи дату: «✎ ваша сума на цей місяць; на «Регулярних» 9 400 ₴: …».
 * keep: що скрипт востаннє хотів для планів (tagPlansSync_, REG_KEEP_PROP). Не змінено: ''.
 */
function planOwnHint_(o, keep) {
  if (!o || o.e !== STATUS_REG || String(o.d).indexOf(REG_TAG) !== 0 || !o.key) return '';
  const s = keep && keep[md5Short_(String(o.d).split(' · ')[0]).slice(0, 12)];
  if (!s) return '';
  const p = String(s).split('|'), d0 = p[0], a0 = Number(p[1]);
  const sum = Math.abs(Number(o.b) - a0) >= 0.005, day = o.key !== d0;
  if (!sum && !day) return '';
  return PLAN_OWN + (sum && day ? 'ваші сума й дата' : sum ? 'ваша сума' : 'ваша дата') + ' на цей місяць; на «' + PAY_SHEET + '» ' +
    [sum ? money0_(a0) : '', day ? dd_(d0) : ''].filter(Boolean).join(', ') + ': змініть там, щоб діяло щомісяця';
}

/*
 * «Комісія за грейс» (версія 41, модуль «💳 Кредитний ліміт і грейс»): рядок «Регулярних», суму (C) і «З» (F) якого ставить скрипт:
 * C = «Грейс: комісія, якщо все переказами» (шапка журналу, J2), F = строк грейсу. Щомісяця, день 31 (останній день місяця), «Комісії й відсотки
 * банку». Боргу на грейсі немає: сума 0, планів немає. Не потрібна: «ні» (чи видаліть рядок: сам більше не з'явиться).
 * Версія 0.5.18: рядка немає й ви його не видаляли (скажімо, крок 41 не знайшов вільного рядка): синхронізація планів додає його сама.
 */
const GRACE_RULE = 'Комісія за грейс', GRACE_NOTE = '💳 Суму й «З» ставить скрипт: комісія, якщо весь борг на грейсі закривати переказами з ліміту ' +
  '(шапка журналу, J2), на строк грейсу. Не потрібна: «ні».';
/** Стан рядка (document property): seen (рядок є), gone (був і зник: ви видалили, не повертаємо), full (немає куди додати). Версія 0.5.18. */
const GRACE_ROW_KEY = 'grace_row';

/** Журнал уже з записами (не лише плани): нова порожня таблиця рядка «Комісія за грейс» сама не отримує (прикладів і так досить). */
function journalUsed_(ss) { return !!ss.getSheetByName(JOURNAL) && readJournal_(ss).some(o => !o.blank && !isPlan_(o.e) && String(o.d).indexOf(DEMO_TAG) !== 0); }   // демо-місяць не рахується

/**
 * Рядок «Комісія за грейс» на «Регулярних»: у перший вільний рядок; вільного немає: замість останнього нечіпаного прикладу шаблону
 * («💡 Приклад», «Увімкнено: ні», назва з прикладів). → { i: індекс рядка або −1, ex: назва прикладу, який замінено }
 */
function graceRowPut_(sh) {
  const n = REG_LAST - REG_FIRST + 1, v = sh.getRange(REG_FIRST, 1, n, REG_IN_N).getValues(), notes = sh.getRange(REG_FIRST, 1, n, 1).getNotes();
  let i = v.findIndex(r => !r.some(x => x !== '' && x !== null)), ex = '';
  if (i < 0) {
    for (let k = n - 1; k >= 0 && i < 0; k--) {
      const name = String(v[k][0]).trim();
      if (String(notes[k][0] || '').indexOf(REG_EX_MARK) === 0 && REG_EXAMPLES.some(x => x[0] === name) && String(v[k][8]).trim() === MOD_NO) { i = k; ex = name; }
    }
    if (i >= 0) sh.getRange(REG_FIRST + i, 1, 1, REG_N).clearContent();
  }
  if (i < 0) return { i: -1, ex: '' };
  sh.getRange(REG_FIRST + i, 1, 1, REG_IN_N).setValues([[GRACE_RULE, CAT_FEE, 0, 31, REG_PER[0], '', '', '', MOD_YES, '', RK.pay, '', '', '', '', '']]);
  sh.getRange(REG_FIRST + i, 1).setNote(GRACE_NOTE);
  return { i: i, ex: ex };
}

/**
 * Сума (C) і «З» (F) рядка «Комісія за грейс» з «Головного». Рядка немає (версія 0.5.18): додаємо сам, якщо модуль «💳 Ліміт» увімкнено, журнал
 * уже з записами і ви його не видаляли (видалили: більше не з'являється). → '' | 'changed' | 'added' | 'added:приклад' | 'full'
 */
function graceRuleSync_(ss) {
  const sh = ss.getSheetByName(REG_SHEET);
  if (!sh || !regIsX_(sh) || !modOn_('credit') || !ss.getSheetByName(MAIN_SHEET)) return '';
  const dp = PropertiesService.getDocumentProperties(), was = dp.getProperty(GRACE_ROW_KEY) || '';
  const n = REG_LAST - REG_FIRST + 1, names = sh.getRange(REG_FIRST, 1, n, 1).getValues().map(r => String(r[0]).trim());
  let i = names.indexOf(GRACE_RULE), out = '';
  if (i < 0) {
    if (was === 'seen') { dp.setProperty(GRACE_ROW_KEY, 'gone'); return ''; }       // ви видалили рядок: не повертаємо
    if (was === 'gone' || !journalUsed_(ss)) return '';
    const put = graceRowPut_(sh);
    if (put.i < 0) { if (was !== 'full') dp.setProperty(GRACE_ROW_KEY, 'full'); return 'full'; }
    i = put.i; out = put.ex ? 'added:' + put.ex : 'added';
  }
  if (was !== 'seen') dp.setProperty(GRACE_ROW_KEY, 'seen');
  const m = mainByLabel_(ss), fee = Math.max(0, Math.round(Number(m(MAIN_GRACE[10])) || 0)), due = m(MAIN_GRACE[5]), tz = ss.getSpreadsheetTimeZone();
  const cur = sh.getRange(REG_FIRST + i, 3, 1, 4).getValues()[0], dueKey = dateKey_(due, tz), curKey = dateKey_(cur[3], tz);
  if (Math.abs((Number(cur[0]) || 0) - fee) >= 1) { sh.getRange(REG_FIRST + i, 3).setValue(fee); out = out || 'changed'; }
  if (/^\d{4}-\d\d-\d\d$/.test(dueKey) && dueKey !== curKey) { sh.getRange(REG_FIRST + i, 6).setValue(Utilities.parseDate(dueKey, tz, 'yyyy-MM-dd')); out = out || 'changed'; }
  return out;
}

/** Текст для звіту: що сталося з рядком «Комісія за грейс». Нічого: ''. */
function graceRowText_(st) {
  if (st === 'full') return '⚠️ «' + GRACE_RULE + '»: ' + payFull_();
  if (String(st).indexOf('added') === 0) return '«' + PAY_SHEET + '»: додано рядок «' + GRACE_RULE + '»' + (st.length > 5 ? ' (замість прикладу «' + st.slice(6) + '»)' : '') +
    ': суму й «З» ставить скрипт, план у журналі на строк грейсу. Не потрібен: «' + PAY_CH + '», «' + PAY_DO.close + '».';
  return '';
}

/** Крок 41: рядок «Комісія за грейс» на «Регулярних», якщо його ще немає (модуль «💳 Кредитний ліміт» увімкнено: «так»). → чи додано */
function graceRuleAdd_(ss) {
  const sh = ss.getSheetByName(REG_SHEET);
  if (!sh || !regIsX_(sh)) return false;
  const n = REG_LAST - REG_FIRST + 1;
  if (sh.getRange(REG_FIRST, 1, n, 1).getValues().some(r => String(r[0]).trim() === GRACE_RULE)) return false;
  const put = graceRowPut_(sh);
  if (put.i < 0) return false;
  if (!modOn_('credit')) sh.getRange(REG_FIRST + put.i, 9).setValue(MOD_NO);
  graceRuleSync_(ss);
  return true;
}

/** Меню: оновити плани зараз. */
function regularNow() {
  if (!menuOk_('🔁 Платежі')) return;
  const ss = SpreadsheetApp.getActive();
  if (!ss.getSheetByName(REG_SHEET)) { try { schemaRun_(ss); } catch (e) { show_('🔁 Платежі', ['⚠️ ' + esc_(e.message)]); return; } }
  const r = regPlansSync_(ss);
  show_('🔁 Платежі', ['Плани в журналі: +' + r.added + ', оновлено ' + r.updated + ', прибрано ' + r.removed + '.', 'Що, коли й скільки: «' + PAY_SHEET + '».',
    esc_(graceRowText_(r.grace))].filter(Boolean));
}
