/** 41_Steps.gs: Версія таблиці кроками: збирання з нуля, оновлення після нового коду, «🩺 Стан таблиці». */

/*
 * Будова таблиці: кроки з номерами (STEPS). Таблиця пам'ятає, до якого кроку дійшла (властивість документа schema_v).
 * «🚀 Почати» у порожній таблиці проходить усі кроки. Після нового коду mbsTick (кожні 15 хв) бачить нові кроки,
 * робить копію таблиці й застосовує їх по черзі. Кожен крок спершу перевіряє, чи вже зроблено (done), і будує лише те,
 * чого бракує: аркуші з вашими даними (журнал, довідник, налаштування, залишки, правила) ніколи не перебудовуються.
 * «Зробити копію» властивостей і розкладів не копіює, тож версія й позначки зроблених кроків стоять ще й у схованій клітинці «Налаштувань» (copyStamp_):
 * перший клік у свіжій копії лише ставить розклади, а не проходить старі кроки знову (copyAdopt_, версія 0.6.0).
 * Новий крок: функція тут або в окремому файлі, рядок у STEPS.
 */

const STEPS = [
  { v: 1, title: '📒 Основа: журнал, довідник, налаштування, залишки банку, місяці, дні, історія',
    auto: ss => stepBase_(ss), done: ss => [SETTINGS_SHEET, DICT_SHEET, CP_SHEET, JOURNAL, MONTHS_SHEET, DAYS_SHEET, HISTORY_SHEET, H_CAT_SHEET].every(n => !!ss.getSheetByName(n)) },
  { v: 2, title: '🏦 Банк: «Правила» і «Банк»', auto: ss => stepBank_(ss), done: ss => !!ss.getSheetByName(RULES_SHEET) && !!ss.getSheetByName(BANK_SHEET) },
  { v: 3, title: '🧭 «Головне» з графіками, «Перевірка», шапка журналу', auto: ss => stepMain_(ss), done: ss => !!ss.getSheetByName(MAIN_SHEET) && !!ss.getSheetByName(CHECK_SHEET) },
  { v: 4, title: '⏱ Розклади: порядок журналу, нічні копії; захист з попередженням', auto: ss => stepSchedules_(ss),
    done: ss => hasTrigger_(TRG.tick) && hasTrigger_(TRG.edit) && (!modOn_('backup') || hasTrigger_(TRG.backup)) &&
      (!modOn_('backup') || PropertiesService.getDocumentProperties().getProperty('prot') === 'off' || protectionOn_(ss)) },
  { v: 5, title: '🚀 «Старт», «Рахунки», сім\'я, «ФОП», виписки', auto: ss => stepFamily_(ss),
    done: ss => (!!ss.getSheetByName(START_SHEET) || !!ss.getSheetByName(START_OLD)) && [ACC_SHEET, FOP_SHEET].every(n => !!ss.getSheetByName(n)) && !!ss.getSheetByName(JOURNAL) &&
      journalHasAccounts_(ss) && String(ss.getSheetByName(SETTINGS_SHEET).getRange('A12').getValue()) === 'Сім\'я' },
  { v: 6, title: '🧩 Модулі, «Борги», грейс Mono, радник Gemini, оновлення', auto: ss => stepModules_(ss),
    done: ss => startHasModules_(ss) && !!PropertiesService.getDocumentProperties().getProperty('mods') &&
      mainHasLabel_(ss, 'Грейс: строк') &&
      String(ss.getSheetByName(SETTINGS_SHEET).getRange('A22').getValue()) === 'Радник і нагадування' },
  { v: 7, title: '🧭 Шапка журналу: мої, бюджети зі смужками, прогноз, грейс', auto: ss => stepHeader_(ss), done: ss => headerIsNew_(ss) },
  { v: 8, title: '🗂 Менше вкладок: «Регулярні», «Дані графіків», службові аркуші сховано', auto: ss => stepTabs_(ss),
    done: ss => [REG_SHEET, CH_SHEET].every(n => !!ss.getSheetByName(n)) && modHas_(ss, 'service') },
  { v: 9, title: '📊 «Charts» і «charts_mob» (темні дашборди) замість «Головного» й «📱 Телефону»', auto: ss => stepDash_(ss),
    done: ss => [DASH_SHEET, MOB_SHEET].every(n => !!ss.getSheetByName(n)) && !ss.getSheetByName(PHONE_SHEET) && !chartsDataOld_(ss) },
  { v: 10, title: '🗂 На виду лише «Старт», «Журнал», «Регулярні», «Charts» і «charts_mob»; приклади регулярних платежів і боргів', auto: ss => stepVisible_(ss),
    done: ss => (!startHasModules_(ss) || modHas_(ss, 'service')) && (!ss.getSheetByName(REG_SHEET) || !!PropertiesService.getDocumentProperties().getProperty('reg_ex')) },
  { v: 11, title: '🤖 «Мої правила» для радника Gemini на «Налаштуваннях»; навичка Gemini версії ' + ADV_SKILL.v, auto: ss => stepRules_(ss),
    done: ss => !ss.getSheetByName(SETTINGS_SHEET) || String(ss.getSheetByName(SETTINGS_SHEET).getRange('A26').getValue()) === ADV_RULES_HEAD },
  { v: 12, title: '🚀 Простіший «Старт»: кроки з номерами панелі; перемикачі модулів у «🚀 Підключення», крок 5', auto: ss => stepStart12_(ss),
    done: ss => !ss.getSheetByName(SETTINGS_SHEET) || (!modOldOnStart_(ss) && !!modBlock_(ss)) },
  { v: 13, title: '🧭 Категорії з банку: зарплата за коментарем, погашення розстрочок, нові мережі й MCC, правила за отримувачем', auto: ss => stepRules13_(ss),
    done: ss => !ss.getSheetByName(RULES_SHEET) || !!PropertiesService.getDocumentProperties().getProperty('rules_v13') },
  { v: 14, title: '✅ Операції з банку з визначеною категорією одразу «✅ факт» (вимкнути: «Налаштування», B35)', auto: ss => settingsAutoFactUpgrade_(ss).map(x => 'Додано: ' + x + '.'),
    done: ss => !ss.getSheetByName(SETTINGS_SHEET) || String(ss.getSheetByName(SETTINGS_SHEET).getRange('A35').getValue()) === AUTO_FACT_LABEL },
  { v: 15, title: '⚡ «Старт» став «Швидким підключенням»: стан таблиці й покрокова інструкція для ШІ (Gemini чи іншого)', auto: ss => stepQuick15_(ss),
    done: ss => !ss.getSheetByName(START_OLD) && !!ss.getSheetByName(START_SHEET) && String(ss.getSheetByName(START_SHEET).getRange('A1').getValue()) === QUICK_TITLE },
  { v: 16, title: '↩ Повернення за покупку: мінус у категорії покупки зменшує її витрати й повертає гроші в «мої»; імпорт з банку розпізнає «Скасування. …»',
    auto: ss => stepRefund16_(ss), done: ss => !ss.getSheetByName(JOURNAL) || refundFormulaOk_(ss) },
  { v: 17, title: '💳 Покупки частинами й розстрочки на «Боргах»: вид, назва в банку, «Закрито», прогрес, ліміти Mono з перевіркою; борги місяця й ліміт у шапці журналу',
    auto: ss => stepParts17_(ss), done: ss => !ss.getSheetByName(DEBTS_SHEET) || debtsNew_(ss) },
  { v: 18, title: '📊 «Регулярні»: шапка-плитки як у «Charts» (собі й інвестиції, підключено, лишається, цей місяць, 30 днів, борги); категорії «Заплати собі» й «Інвестиції»',
    auto: ss => stepReg18_(ss), done: ss => !ss.getSheetByName(REG_SHEET) || regHeaderNew_(ss) },
  { v: 19, title: '🗓 «Вільно» наступного місяця з «моїх» (дохід мінус відкладене, плани й бюджети), «Мін.» лише від сьогодні',
    auto: ss => stepFree19_(ss), done: ss => freeNew_(ss) },
  { v: 20, title: '🎨 «Регулярні»: угорі «Заплати собі» й «Інвестиції», далі ваші рядки, приклади внизу; кольори груп, вимкнені сірі',
    auto: ss => stepRegOrder20_(ss), done: ss => regKeyOk_(ss) },
  { v: 21, title: '🛍 Категорії «' + CAT_PROM + '», «' + CAT_MONO + '», «' + CAT_NP + '», «' + CAT_CASH + '» з правилами; «З Білої картки»: між своїми; надходження від ТОВ: зарплата; правила «' + RULE_SPARE + '»; старі чернетки отримують категорію',
    auto: ss => stepShops21_(ss), done: ss => !!PropertiesService.getDocumentProperties().getProperty('shops_v21') || !ss.getSheetByName(RULES_SHEET) },
  { v: 22, title: '🛡 Журнал без стирання: стерте записане й видалені рядки повертаються; прибрати рядки: меню «' + WIPE_T + '…»',
    auto: ss => stepProtect22_(ss), done: ss => !ss.getSheetByName(JOURNAL) || (!!ss.getSheetByName(SHADOW_SHEET) && hasTrigger_(TRG.change)) },
  { v: 23, title: '🧾 Податки ФОП за кодом бюджету в описі («ГУК у … обл./18050400»): єдиний податок, військовий збір, ЄСВ; старі чернетки отримують категорію',
    auto: ss => stepTax23_(ss), done: ss => !!PropertiesService.getDocumentProperties().getProperty('tax_v23') || !ss.getSheetByName(RULES_SHEET) },
  { v: 24, title: '💳 «На картці» з чернетками з банку (операція без категорії вже змінила залишок); кольори «Регулярних» знову, якщо зникли',
    auto: ss => stepCard24_(ss), done: ss => !ss.getSheetByName(JOURNAL) || journalColOk_(ss, JC.signedAll) },
  { v: 25, title: '🎨 Новий стиль «Регулярних»: увімкнені яскраві кольором групи, вимкнені й приклади блідо-сірі; колір одразу після правки',
    auto: ss => stepRegStyle25_(ss), done: ss => !ss.getSheetByName(REG_SHEET) || !!PropertiesService.getDocumentProperties().getProperty('reg_style_v25') },
  { v: 26, title: '🧮 Формули журналу знову там, де їх стерли (тип, «мої», з ліміту); рядки «з ліміту» помітні: сума й категорія помаранчеві, «Причина» яскраво',
    auto: ss => stepJournalFix26_(ss), done: ss => !ss.getSheetByName(JOURNAL) || !!PropertiesService.getDocumentProperties().getProperty('jfix_v26') },
  { v: 27, title: '💳 Комісія за переказ з ліміту за видом картки Mono: Platinum 3,5 %, інші 4 % (якщо ви не міняли «Налаштування», B10)',
    auto: ss => stepRate27_(ss), done: ss => !ss.getSheetByName(SETTINGS_SHEET) || !!PropertiesService.getDocumentProperties().getProperty('rate_v27') },
  { v: 28, title: '📅 Витрати після зарплати наступного місяця йдуть у «мої» цього наступного місяця; «Мої після операції» видно в кожному рядку («до старту» для давніших)',
    auto: ss => stepBudgetMonth28_(ss), done: ss => !ss.getSheetByName(JOURNAL) || (journalHas_(ss, 'J', '"' + J_BEFORE + '"') &&
      journalHas_(ss, JC.bmonth, 'MINIFS(')) },                                                // Q і J з версій 31 і 33 інші, тож лише ознаки
  { v: 29, title: '🔮 Прогноз для планів: «Мої після операції» й для майбутніх; колонка «Прогноз»: ⛔ касовий розрив, ⚠ близько до ліміту, ▲ з ліміту; у Telegram: що перенести',
    auto: ss => stepForecast29_(ss), done: ss => !ss.getSheetByName(JOURNAL) || (journalHas_(ss, 'J', '$AI$' + J_FIRST + ':$AI') && journalHas_(ss, JC.forecast, 'N(AI{r})') &&
      journalColOk_(ss, JC.planMine)) },                                                     // K і J з версії 34 інші, тож лише ознаки
  { v: 30, title: '🔁 Усе в «Регулярних»: вид рядка (частинами з комісією 0, розстрочка з вашою комісією, кредит, позика, бюджет на місяць), сума всього, графік до останнього платежу, ' +
    'ліміти боргів; аркуш «' + DEBTS_SHEET + '» перенесено; у шапці бюджети цього тижня',
    auto: ss => stepUnify30_(ss), done: ss => !ss.getSheetByName(REG_SHEET) || (regIsX_(ss.getSheetByName(REG_SHEET)) && !ss.getSheetByName(DEBTS_SHEET) &&
      String(ss.getSheetByName(REG_SHEET).getRange(REG_FIRST, colNum_(RH.debt)).getFormula()) !== '') },
  { v: 31, title: '📅 Бюджетний місяць від зарплати до зарплати: день зарплати таблиця бере з «Регулярних» сама (питати не треба); зарплата прийшла на кілька днів раніше: теж рахується',
    auto: ss => stepSalary31_(ss), done: ss => !ss.getSheetByName(JOURNAL) || journalColOk_(ss, JC.bmonth) },
  { v: 32, title: '🔔 Аркуш «' + NOTIFY_SHEET + '»: усі сповіщення Telegram рядками, «так» / «ні» й умова (скажімо, після імпорту лише якщо є нові операції); ' +
    '«' + START_SHEET + '» сховано (його читає ШІ)', auto: ss => stepNotify32_(ss), done: ss => !!ss.getSheetByName(NOTIFY_SHEET) },
  { v: 33, title: '🏦 Чернетки з банку одразу в «моїх» (сумою банку, навіть без категорії); «Комісії й відсотки банку»: витрата, не борг',
    auto: ss => stepDrafts33_(ss), done: ss => !ss.getSheetByName(JOURNAL) || (journalColOk_(ss, JC.mineIn) && journalColOk_(ss, JC.out) && journalHas_(ss, 'J', 'Y{r}="")')) },
  { v: 34, title: '📅 «Мої» від кожної зарплати до наступної (дві зарплати на місяць: два періоди); мінус старого періоду лишається в ньому «з ліміту», новий починається з нуля. ' +
    '«Прогноз»: ▶ новий період, ⛔ раз на день з тим, до якого дня й що закриє, «кінець періоду»; над ним: коли увійдете в ліміт і розрив',
    auto: ss => stepPeriods34_(ss), done: ss => !ss.getSheetByName(JOURNAL) || periodsOk_(ss) },
  { v: 35, title: '↔ Колонка «Можна переносити» на «Регулярних» і порада, що перенести на наступну зарплату; бюджет на місяць тижневими планами в прогнозі; ' +
    'у Telegram окремо: коли увійдете в ліміт',
    auto: ss => stepFlex35_(ss), done: ss => flexOk_(ss) },
  { v: 36, title: '🔵 Плани в журналі сині всім рядком: «Тип», «Мої після операції» й «Прогноз» теж (мінус лишається червоним)',
    auto: ss => stepPlanColor36_(ss), done: ss => !ss.getSheetByName(JOURNAL) || planColorOk_(ss) },
  { v: 37, title: '💚 «Мої» починає нова зарплата лише тоді, коли вона справді прийшла (з банку чи вашим записом), а не за планом на сьогодні; ' +
    'шапка «Регулярних» не рахує зарплату як платіж',
    auto: ss => stepPayActual37_(ss), done: ss => !ss.getSheetByName(JOURNAL) || payActualOk_(ss) },
  { v: 38, title: '🔁 Плани закриваються переказами розумніше: одразу після зарплати (раніше за дату плану), відомому отримувачу за будь-якої суми, ' +
    'частинами, одним переказом на два плани, між своїми картками; «💡 схоже, вже сплачено» в «Прогнозі» плану; «Погашення наступного платежу X»: магазин X',
    auto: ss => stepPlanMatch38_(ss), done: ss => !ss.getSheetByName(JOURNAL) || planMatchOk_(ss) },
  { v: 39, title: '☑ Виконаний регулярний план лишається в журналі сірим рядком «☑ план виконано» (ні в «мої», ні в статистику не йде), факт окремим рядком; ' +
    'аркуш «' + PF_SHEET + '»: де факт розійшовся з планом (категорії, ₴ і %, раніше чи пізніше) і Telegram 1-го числа; оплата раніше закриває план усього місяця; ' +
    '«Погашення наступного платежу X» закриває найближчий план X; назва рядка в коментарі',
    auto: ss => stepPlanDone39_(ss), done: ss => !ss.getSheetByName(JOURNAL) || planDoneOk_(ss) },
  { v: 40, title: '🧭 Причина «з ліміту» ставиться сама: ваша звичка (тричі той самий магазин), кредит, здоров\'я, подарунки, відпочинок, ремонт, велика сума ' +
    '(від 15 % надходжень у «мої» чи суми з «Налаштувань», B38), «чорна діра»: імпульс; решта: «Не вистачило до зарплати». Вимкнути: «Налаштування», B37',
    auto: ss => stepReasons40_(ss), done: ss => !ss.getSheetByName(SETTINGS_SHEET) || String(ss.getSheetByName(SETTINGS_SHEET).getRange('A37').getValue()) === REASONS_AUTO_LABEL },
  { v: 41, title: '📅 Шапка журналу (G1:H1): весь місяць «моїх» (хоч дві зарплати чи щотижня), а не до наступної зарплати; «Комісія за грейс» на «Регулярних» ' +
    '(суму й строк ставить скрипт, щомісяця в останній день); «📏 План і факт» перед «🔔 Сповіщеннями»; «Прогноз» порожній у рядках до старту обліку',
    auto: ss => stepMonthGrace41_(ss), done: ss => (!ss.getSheetByName(MAIN_SHEET) || mainHasLabel_(ss, MAIN_MON.tot)) &&
      (!ss.getSheetByName(JOURNAL) || journalHas_(ss, JC.forecast, 'J{r}="' + J_BEFORE + '"')) &&
      (!ss.getSheetByName(REG_SHEET) || PropertiesService.getDocumentProperties().getProperty('grace_rule') === '1') },
  { v: 42, title: '💳 Перекидання для грейсу: переказ з ліміту на свою картку (з комісією) і назад на ту саму картку тепер «між своїми», а не червоні «уточніть»; ' +
    'комісія закриває план «Комісія за грейс». Перекази між своїми з банку йдуть у залишок картки (L): грейс бачить погашення, «Дні» точніші',
    auto: ss => stepGraceTrips42_(ss), done: ss => !ss.getSheetByName(JOURNAL) || graceReady_(ss) },
  { v: 43, title: '🏦 «Регулярні», R «Лишилось»: не сходиться з банком (почали облік посеред розстрочки, платежі під іншою назвою)? Впишіть суму ' +
    '«Залишилось сплатити» з застосунку банку: це звірка, далі скрипт віднімає лише нові платежі цього боргу',
    auto: ss => stepBankLeft43_(ss), done: ss => regBankHeadOk_(ss) },
  { v: 44, title: '💳 «На картці» як у банку: кожен рядок з банку йде в залишок картки сумою банку (банка «На %», тип «Резерв», один переказ на два плани); ' +
    '↩ повернення «в обробці», які імпорт історії пропустив, дописано; «Місяці»: «На картці на кінець місяця» до першої контрольної точки назад від неї',
    auto: ss => stepMoney44_(ss), done: ss => moneyOk44_(ss) },
  { v: 45, title: '📉 Прогноз і шапка: шапка журналу (G1:H1) і плитка «мої до кінця місяця» за календарний місяць; «Можна на день» з планами до зарплати; ' +
    '«з ліміту без причини»: факти цього місяця; чернетки від старту обліку; «швидше норми» проти норми до кінця тижня; «Перевірка» не рахує «між своїми» рядками без формул',
    auto: ss => stepForecast45_(ss), done: ss => forecastOk45_(ss) },
  { v: 46, title: '💳 Частинами й борги: «Повернення платежу X» (Mono скасував платіж частинами) у категорії й з тегом того платежу, мінусом; ' +
    'рядок «наступного платежу X», коли «X» уже є (інша покупка в тому ж магазині), стає «X (2)»',
    auto: ss => stepParts46_(ss), done: ss => partsOk46_(ss) },
  { v: 47, title: '🫙 Накопичення окремо: поповнення своєї банки Mono чи депозиту не витрата й не червоне «уточніть» («Заощадження» чи план накопичень поруч, ' +
    'як «Заплати собі»), зняття мінусом, гроші повертаються в «мої»; на «Регулярних» під лімітами «💰 Накопичення» (банки Mono з залишком і ціллю пише скрипт, ' +
    'депозит та інше вписуєте ви); «💡 схоже, вже сплачено»: одна операція на одному плані, без банок і перекидань для грейсу; «Переказ на картку» за історією ' +
    'більше не стає «між своїми» сам',
    auto: ss => stepSavings47_(ss), done: ss => savingsOk47_(ss) },
  { v: 48, title: '🛒 Бюджети: тижневі плани разом = бюджет мінус витрачене, як «лишилось» у «Стані» (без обмеження нормою на дні, що лишились); ' +
    'шапка «Регулярних» «🛒 Бюджети» рахує й чернетки з банку; «Місяці»: план категорії лише з місяця старту обліку чи «З» бюджету, а не в кожному місяці року',
    auto: ss => stepBudgets48_(ss), done: ss => regBudSpentOk_(ss) && monthsPlanOk_(ss) },
  { v: 49, title: '🧹 Дрібне: ваші сума, дата й дописаний коментар синього плану лишаються, доки не зміните правило на «Регулярних» («Прогноз» показує «✎ …», ' +
    'що там інакше); «Усі» в «Непомітних витратах» на «charts_mob» без #ERROR!; «Шаблон: версія» на «Налаштуваннях» з кожною версією; сортування більше ' +
    'не міняє місцями операцію і її комісію; «Банк: залишок після операції» з лімітом на час операції',
    auto: ss => stepSmall49_(ss), done: ss => smallOk49_(ss) },
  { v: 50, title: '🖼 Графіки в Telegram: після тексту ранкового підсумку, імпорту з банку, тижня й місяця приходить відповідний графік картинкою ' +
    '(дані ті самі, що на «' + DASH_SHEET + '»); вимикач на кожне сповіщення: нова колонка «Графік» на «' + NOTIFY_SHEET + '»',
    auto: ss => stepPics50_(ss), done: ss => picsOk50_(ss) },
  { v: 51, title: '🖼 Графіки в Telegram: у кожного сповіщення свої графіки про те саме, що й текст (тиждень по днях і за категоріями, місяць за категоріями, ' +
    'сьогодні за категоріями, бюджети, план і факт), у ранковому другий графік щодня інший; новий вигляд картинок і головні цифри в підписі під ними',
    auto: ss => stepPics51_(ss), done: ss => picsOk51_(ss) },
  { v: 52, title: '💳 Нові покупки частинами не губляться: «Платіж X» завжди перший платіж покупки (і без «monomarket», і «X- monomarket», «X_monomarket»), ' +
    'немає вільного рядка на «Регулярних»: місце звільняє приклад; уже записані покупки без рядка додано в борги; вставлений рядок «Регулярних» отримує свої формули',
    auto: ss => stepParts52_(ss), done: ss => !ss.getSheetByName(JOURNAL) || !ss.getSheetByName(REG_SHEET) ||
      PropertiesService.getDocumentProperties().getProperty('parts_v52') === '1' },
  { v: 53, title: '↔ Свої картки, позики й «з ліміту»: гроші з вашої картки, якої немає в таблиці, йдуть у «мої»; «Розстрочка на картку»: борг, а не ваші гроші; ' +
    'повернення спершу зменшує «з ліміту»; зняття з банки не робить «відкладено на погашення» від\'ємним',
    auto: ss => stepMine53_(ss), done: ss => !ss.getSheetByName(JOURNAL) || (limitOk53_(ss) && PropertiesService.getDocumentProperties().getProperty('own_v53') === '1') },
  { v: 54, title: '🤝 Хто який план закриває: людина, якій платите за кількома планами, не стає «Назвою в банку» одного з них; покупка карткою не закриває борг людині; ' +
    'борг банку закривають лише його операції; «Кредит готівкою на N днів»: борг з одним планом на день строку, відсотки окремо; «Розстрочка на картку»: платіж і сума ' +
    'з комісією за вашими минулими позиками; «Google» і «Apple»: «Підписки»',
    auto: ss => stepCompat54_(ss), done: ss => !ss.getSheetByName(JOURNAL) || PropertiesService.getDocumentProperties().getProperty('compat_v54') === '1' },
  { v: 55, title: '⏰ План з минулою датою рахується сьогоднішнім днем (у «моїх» нинішнього періоду й у прогнозі) і стоїть угорі журналу; кілька платежів однієї ' +
    'категорії зменшують її план; «якщо тратити як зараз» без оплат за планами; шапка: «💳 У Mono гг:хх» як у застосунку банку й «Борг за лімітом»; ' +
    'імпорт з банку ще й зранку',
    auto: ss => stepToday55_(ss), done: ss => !ss.getSheetByName(JOURNAL) || todayOk55_(ss) },
  { v: 56, title: '💡 Підказки «схоже на план» лише там, де мають зміст (сума ±10 %, свій отримувач); «Видача готівки» в магазині це готівка, а не покупка; ' +
    '«в обробці» більше не зависає: імпорт питає банк від найстарішої такої операції; відомий отримувач дає категорію; закриті борги йдуть в архів, ' +
    'коли на «' + REG_SHEET + '» мало місця',
    auto: ss => stepHints56_(ss), done: ss => !ss.getSheetByName(JOURNAL) || PropertiesService.getDocumentProperties().getProperty('hints_v56') === '1' },
  { v: 57, title: '🧾 «' + FOP_SHEET + '»: ставки, строки й ліміти на 2027 рік; податок рахується за ставкою року, за який платите (ЄСВ за IV квартал 2026 у січні: за 2026-м); ' +
    '«✅» і «Сплачено вручну» окремо для кожного року; рік на аркуші після 20 лютого переходить сам',
    auto: ss => stepFop57_(ss), done: ss => fopOk57_(ss) },
  { v: 58, title: '🔕 Менше Telegram: режим «Тиша · Картинка · Усе» і година вгорі «' + NOTIFY_SHEET + '». Типово «Картинка»: щодня о 7:00 один графік «Гроші до зарплати», ' +
    'тиждень і місяць теж картинками, без тексту й звуку; один рядок зі звуком, лише коли горить. Усе, як було: режим «Усе»',
    auto: ss => stepQuiet58_(ss), done: ss => quietOk58_(ss) },
  { v: 59, title: '🎯 Нова вкладка «' + GOAL_SHEET + '»: куди йдете, коли дійдете і що рухає цю дату. Впишіть ціль, і ранкова картинка починатиметься з неї, а не з витрат; ' +
    'поки мінус, видно місяць, з якого буде плюс, і який платіж закриється першим',
    auto: ss => stepGoal59_(ss), done: ss => goalOk59_(ss) },
  { v: 60, title: '⏱ «П\'ять хвилин» на «' + GOAL_SHEET + '»: нове за тиждень запитаннями з відповіддю в один дотик і три місії на вибір, біля кожної, що станеться з датою цілі. ' +
    'Щоп\'ятниці о 18:00 тихе нагадування, відповісти боту можна цифрою. Обрали чернетці категорію, і її вже враховано',
    auto: ss => stepFive60_(ss), done: ss => fiveOk60_(ss) },
  { v: 61, title: '⏳ Гроші, які ще не прийшли, це «чекаємо», а не «є»: новий статус у журналі. Вам винні чи заплатять за роботу: рядок стоїть з датою, але в «мої», ' +
    '«можна на день» і прогноз не йде, доки гроші не прийдуть',
    auto: ss => stepWait61_(ss), done: ss => waitOk61_(ss) },
  { v: 62, title: '💼 Є друга робота чи замовлення? Поставте галочку внизу «' + GOAL_SHEET + '», і з\'явиться вкладка «' + WORK_SHEET + '»: хто, скільки й коли винен, межа на матеріали, скільки вона дає чистими',
    auto: ss => stepWork62_(ss), done: ss => workOk62_(ss) },
  { v: 63, title: '🛟 На «' + GOAL_SHEET + '» новий блок «Запас»: сюрприз оплачує запас, а не ціль. Нова форма платежу: і до запису видно, що станеться з датою цілі',
    auto: ss => stepPay63_(ss), done: ss => payOk63_(ss) },
  { v: 64, title: '🎯 Ще до трьох цілей поруч з головною на «' + GOAL_SHEET + '»: у кожної своя частка вільних грошей і своя дата. «П\'ять хвилин» тепер питають, кому віддати гроші закритого платежу, ' +
    'чим незвичайний наступний місяць і скільки на свята',
    auto: ss => stepGoals64_(ss), done: ss => goalsOk64_(ss) },
  { v: 65, title: '🔎 Цифри, яким можна вірити: «Історія місяців» сама враховує пізні правки, «☑ план виконано» без факту знову стає планом, біля «Доступно в Mono» видно, коли її вписано',
    auto: ss => stepTails65_(ss), done: ss => tailsOk65_(ss) },
  { v: 66, title: '💳 «' + PAY_SHEET + '» замість полотна цифр: найближчі платежі, борги, рахунки, бюджети й дохід групами, закрите в архіві. Суму можна змінити просто в списку, з телефона теж. ' +
    'Вкладка «' + REG_SHEET + '» тепер схована й працює, як і раніше',
    auto: ss => stepPayments66_(ss), done: ss => paymentsOk66_(ss) },
  { v: 67, title: '✍️ «Доповнити» на «' + PAY_SHEET + '»: покупка частинами однією клітинкою: «чайник 1 200», і видно, скільки сплачено й скільки лишилось. Вкладка з ціллю тепер «' + GOAL_SHEET +
    '», на ній «Моє бачення»; «П\'ять хвилин» питають лише про нове, до п\'яти на тиждень',
    auto: ss => stepFill67_(ss), done: ss => fillOk67_(ss) },
];
/** Остання версія таблиці в цьому коді. */
function schemaLast_() { return STEPS[STEPS.length - 1].v; }
const SCHEMA_RETRY_MS = 6 * 3600 * 1000;
/** Порядок вкладок: робочі зліва, службові (зазвичай сховані) справа. */
const SHEET_ORDER = [GOAL_SHEET, WORK_SHEET, PAY_SHEET, JOURNAL, REG_SHEET, DASH_SHEET, MOB_SHEET, PF_SHEET, NOTIFY_SHEET, START_SHEET, MONTHS_SHEET, DAYS_SHEET, DICT_SHEET, SETTINGS_SHEET, FOP_SHEET,
  MAIN_SHEET, RULES_SHEET, ACC_SHEET, CP_SHEET, BANK_SHEET, HISTORY_SHEET, H_CAT_SHEET, CHECK_SHEET, GOAL_LOG, CH_SHEET, SHADOW_SHEET];

function buildIfMissing_(ss, name, fn, out) { if (!ss.getSheetByName(name)) { fn(ss); out.push('«' + name + '» ✓'); } }

function stepBase_(ss) {
  const out = [];
  buildIfMissing_(ss, SETTINGS_SHEET, buildSettings_, out);
  buildIfMissing_(ss, DICT_SHEET, buildDictionary_, out);
  buildIfMissing_(ss, ACC_SHEET, buildAccounts_, out);
  buildIfMissing_(ss, CP_SHEET, buildCheckpoints_, out);
  buildIfMissing_(ss, JOURNAL, buildJournal_, out);
  buildIfMissing_(ss, MONTHS_SHEET, buildMonths_, out);
  buildIfMissing_(ss, DAYS_SHEET, buildDays_, out);
  if (!ss.getSheetByName(HISTORY_SHEET) || !ss.getSheetByName(H_CAT_SHEET)) { buildHistory_(ss); out.push('«' + HISTORY_SHEET + '» ✓'); }
  return out.length ? ['Додано: ' + out.join(', ') + '.'] : ['Усе вже було.'];
}

function stepBank_(ss) {
  const out = [];
  buildIfMissing_(ss, RULES_SHEET, buildRules_, out);
  buildIfMissing_(ss, BANK_SHEET, buildBankLog_, out);
  return out.length ? ['Додано: ' + out.join(', ') + '. Підключити банк: «🚀 Підключення», крок 1.'] : ['Усе вже було.'];
}

function stepMain_(ss) {
  const out = [];
  buildIfMissing_(ss, MAIN_SHEET, buildMain_, out);
  buildIfMissing_(ss, FOP_SHEET, buildFop_, out);
  buildIfMissing_(ss, CHECK_SHEET, buildCheck_, out);
  if (!ss.getSheetByName(START_OLD)) buildIfMissing_(ss, START_SHEET, buildStart_, out);   // старий «Старт» перейменує крок 15
  return out.length ? ['Додано: ' + out.join(', ') + '.'] : ['Усе вже було.'];
}

function stepSchedules_(ss) {
  ensureTickTriggers_(ss);
  const bk = modOn_('backup');
  if (bk && !hasTrigger_(TRG.backup)) ensureBackupTrigger_(ss);
  const dp = PropertiesService.getDocumentProperties(), lines = ['Порядок журналу: після кожної правки і кожні ' + TICK_MIN + ' хв ✓',
    bk ? 'Нічні копії: щодня о ' + pad2_(BACKUP_HOUR) + ':00 ✓' : 'Нічні копії: модуль вимкнено'];
  if (bk && dp.getProperty('prot') !== 'off') { const r = applyProtection_(ss); lines.push('Захист з попередженням: ' + r.done.length + ' аркушів ✓' + (r.skipped.length ? ' (пропущено: ' + r.skipped.join('; ') + ')' : '')); }
  return lines;
}

/**
 * Версія 5 для вже зібраної таблиці: нові аркуші, колонки журналу «Рахунок» і службові формули, блок «Сім'я», «Чий бюджет»,
 * правила податків; «Місяці», «Головне» й «Перевірка» перебудовуються (там лише формули; рік і «Хто» на «Місяцях» лишаються).
 * Ваші дані (журнал A…H, довідник, правила, залишки, налаштування) не змінюються.
 */
function stepFamily_(ss) {
  const out = [].concat(settingsUpgrade_(ss), dictUpgrade_(ss), rulesUpgrade_(ss));
  buildIfMissing_(ss, ACC_SHEET, buildAccounts_, out);
  buildIfMissing_(ss, FOP_SHEET, buildFop_, out);
  const j = ss.getSheetByName(JOURNAL);
  if (j && !journalHasAccounts_(ss)) { buildJournal_(ss); out.push('журнал: колонка «Рахунок» і службові формули'); }
  const b = ss.getSheetByName(BANK_SHEET);
  if (b && String(b.getRange('L4').getValue()) !== 'Рахунок') { ensureSize_(b, 0, BANK_LOG_N).getRange('L4').setValue('Рахунок').setFontWeight('bold'); }
  if (ss.getSheetByName(MONTHS_SHEET)) { buildMonths_(ss); out.push('«' + MONTHS_SHEET + '»: фільтр «Хто», без рахунків ФОП'); }
  if (ss.getSheetByName(MAIN_SHEET)) buildMain_(ss);
  if (ss.getSheetByName(CHECK_SHEET)) { buildCheck_(ss); out.push('«' + CHECK_SHEET + '»: ФОП і рахунки'); }
  if (!ss.getSheetByName(START_OLD)) buildIfMissing_(ss, START_SHEET, buildStart_, out);   // старий «Старт» перейменує крок 15
  if (PropertiesService.getDocumentProperties().getProperty('prot') !== 'off') applyProtection_(ss);
  return out.length ? ['Додано: ' + out.join(', ') + '.'] : ['Усе вже було.'];
}

/**
 * Версія 6: модулі (стан з того, що вже працює), аркуш «Борги», рядки грейсу й боргів на «Головному»,
 * ставка комісії, радник і нагадування на «Налаштуваннях». Ваші дані не змінюються. Наприкінці модулі застосовуються.
 */
function stepModules_(ss) {
  const out = [].concat(settingsUpgrade6_(ss));
  if (ss.getSheetByName(SETTINGS_SHEET) && !startHasModules_(ss)) { modBlockBuild_(ss); out.push('перемикачі модулів (' + MOD_WHERE + ')'); }
  if (ss.getSheetByName(MAIN_SHEET) && !mainHasLabel_(ss, 'Грейс: строк')) { buildMain_(ss); out.push('«' + MAIN_SHEET + '»: грейс Mono й борги'); }
  if (PropertiesService.getDocumentProperties().getProperty('prot') !== 'off' && modOn_('backup')) applyProtection_(ss);
  const lines = modulesApply_(ss, true);
  return (out.length ? ['Додано: ' + out.join(', ') + '.'] : ['Усе вже було.']).concat(lines);
}

/** Версія 7: нова шапка журналу (рядки 1…3) і службові колонки «Довідника» M…U. Дані журналу не змінюються. */
function stepHeader_(ss) {
  if (!ss.getSheetByName(JOURNAL) || !ss.getSheetByName(MAIN_SHEET)) return ['Журналу чи «Головного» ще немає: шапку додасть збирання таблиці.'];
  journalHeader_(ss);
  return ['Шапка журналу: мої й картка, три найгірші бюджети зі смужкою, наступний місяць, ' + (modOn_('credit') ? 'грейс' : 'на день') + '; «№ … ↓» веде на рядок для вводу.'];
}

/**
 * Версія 8: аркуш «Регулярні» (плани з правил), «Дані графіків» (схований), модуль «🗂 Службові аркуші»
 * (типово «ні»: службові аркуші сховано), вкладки в новому порядку. Ваші дані не змінюються.
 */
function stepTabs_(ss) {
  const out = [];
  buildIfMissing_(ss, REG_SHEET, buildRegular_, out);
  if (ss.getSheetByName(DAYS_SHEET) && ss.getSheetByName(DICT_SHEET) && !ss.getSheetByName(CH_SHEET)) { buildChartsData_(ss); out.push('«' + CH_SHEET + '» (схований)'); }
  if (ss.getSheetByName(SETTINGS_SHEET) && !modBlockFull_(ss)) { modBlockAdd_(ss); out.push('модуль «' + modName_('service') + '»'); }
  if (PropertiesService.getDocumentProperties().getProperty('prot') !== 'off' && modOn_('backup')) applyProtection_(ss);
  try { sheetsReorder_(ss); } catch (e) { /* порядок вкладок не критичний */ }
  const lines = modulesApply_(ss, false);
  sheetsVisibility_(ss);
  return (out.length ? ['Додано: ' + out.join(', ') + '.'] : ['Усе вже було.'])
    .concat(lines.filter(l => l.indexOf('Змін немає') < 0), [modOn_('service') ? 'Усі аркуші видно.' : 'Решту аркушів сховано: показати можна модулем «' + modName_('service') + '» (' + MOD_WHERE + ').']);
}

/**
 * Версія 9: «Charts» (комп'ютер) і «charts_mob» (телефон) у темному стилі, як в особистій таблиці: плитки, таблиці, графіки.
 * «Дані графіків» нової будови; «Головне» стає службовим (його цифри читають Telegram і шапка журналу), графіки з нього прибрано;
 * «📱 Телефон» видалено (там були лише формули й графіки). Ваші дані не змінюються.
 */
function stepDash_(ss) {
  if (!ss.getSheetByName(DAYS_SHEET) || !ss.getSheetByName(DICT_SHEET)) return ['«' + DAYS_SHEET + '» чи «' + DICT_SHEET + '» ще немає: дашборди додасть збирання таблиці.'];
  const out = [];
  buildChartsData_(ss);
  const n = dashRefresh_(ss);
  out.push('«' + DASH_SHEET + '» і «' + MOB_SHEET + '»: графіків ' + n);
  const main = ss.getSheetByName(MAIN_SHEET);
  if (main) { dashRemoveOurs_(main, CH_OLD_TITLES); out.push('«' + MAIN_SHEET + '» тепер службовий (графіки переїхали)'); }
  const ph = ss.getSheetByName(PHONE_SHEET);
  if (ph && ss.getSheets().length > 1) { ss.deleteSheet(ph); out.push('«' + PHONE_SHEET + '» видалено: замість нього «' + MOB_SHEET + '»'); }
  if (PropertiesService.getDocumentProperties().getProperty('prot') !== 'off' && modOn_('backup')) applyProtection_(ss);
  try { sheetsReorder_(ss); } catch (e) { /* порядок вкладок не критичний */ }
  sheetsVisibility_(ss);
  try { if (ss.setActiveSheet) ss.setActiveSheet(ss.getSheetByName(DASH_SHEET)); } catch (e) { /* ignore */ }
  return out;
}

/**
 * Версія 10: на виду лише «Старт», «Журнал», «Регулярні», «Charts», «charts_mob» (як в особистій таблиці: журнал, регулярні, графіки);
 * «Місяці», «Дні», «Довідник», «Налаштування», «ФОП», «Борги» сховано разом зі службовими. Модуль «🗂 Службові аркуші»
 * перейменовано на «🗂 Усі аркуші» (ваше «так» / «ні» лишається): «так» показує все.
 * На «Регулярних» приклади з «Увімкнено: ні» (підписки, оренда, бензин, страховка, зарплата, кредит, розстрочка, борги…) у вільних рядках
 * після ваших; на «Боргах» підказка, як додати борг. Ваші рядки й дані не змінюються.
 */
function stepVisible_(ss) {
  const st = ss.getSheetByName(START_SHEET), out = [];
  const nEx = regExamplesAdd_(ss);
  if (nEx) out.push('«' + REG_SHEET + '»: ' + nEx + ' прикладів з «ні» (планів не ставлять)');
  const b = modBlock_(ss);
  if (b) {
    const i = MODS.findIndex(m => m.id === 'service'), m = MODS[i], cell = b.sh.getRange(b.first + i, 1);
    if (String(cell.getValue()) !== m.name) { cell.setValue(m.name); b.sh.getRange(b.first + i, 3).setValue(m.what); out.push('модуль «' + m.name + '» (був «🗂 Службові аркуші»)'); }
    if (!modBlockFull_(ss)) modBlockAdd_(ss);
  }
  try { sheetsReorder_(ss); } catch (e) { /* порядок вкладок не критичний */ }
  try { if (ss.setActiveSheet && st) ss.setActiveSheet(st); } catch (e) { /* активний аркуш не сховати */ }
  sheetsVisibility_(ss);
  try { startRefresh_(ss); } catch (e) { /* чекліст оновиться завтра */ }
  return (out.length ? ['Оновлено: ' + out.join(', ') + '.'] : []).concat([modOn_('service') ? 'Усі аркуші видно (модуль «' + modName_('service') + '» увімкнено).'
    : 'На виду: «' + VISIBLE_SHEETS.join('», «') + '». Решта працює схованою; показати: модуль «' + modName_('service') + '» (' + MOD_WHERE + ').']);
}

/** Версія 11: блок «Мої правила» і новий знімок (розділи «Мої правила», «Де що в таблиці»), якщо радник увімкнений. */
function stepRules_(ss) {
  const out = settingsRulesUpgrade_(ss).map(x => 'Додано: ' + x + '.');
  if (modOn_('advisor')) {
    try { snapshotWrite_(ss); out.push('Знімок для Gemini оновлено.'); } catch (e) { /* знімок оновиться сам уранці */ }
    out.push('Навичка Gemini тепер версії ' + ADV_SKILL.v + ': скопіюйте її ще раз («🚀 Підключення», крок 4) і заповніть «Мої правила».');
  }
  return out;
}

/**
 * Версія 12: блок «🧩 Модулі» переїжджає зі «Старту» на «Налаштування» (рядки 42…) з вашими «так» / «ні»; перемикати: галочки
 * в «🚀 Підключення», крок 5. «Старт»: лише кроки з номерами панелі. Модулі не змінюються.
 */
function stepStart12_(ss) {
  const out = [], was = modRead_(ss);
  if (!modBlock_(ss) || modBlock_(ss).old) { modBlockBuild_(ss, was); out.push('перемикачі модулів: ' + MOD_WHERE); }
  const st = ss.getSheetByName(START_OLD);
  if (st && modOldOnStart_(ss)) {
    const r = st.getRange(MOD_OLD_HEAD, 1, Math.min(MODS.length + 4, st.getMaxRows() - MOD_OLD_HEAD + 1), 4);
    r.clearContent(); r.clearDataValidations(); r.setFontWeight('normal').setFontSize(10).setFontColor('#000000').setHorizontalAlignment('left');
    out.push('«' + START_OLD + '»: без блоку модулів');
  }
  if (PropertiesService.getDocumentProperties().getProperty('prot') !== 'off' && modOn_('backup')) { try { applyProtection_(ss); } catch (e) { /* захист: наступного разу */ } }
  try { modulesIfChanged_(ss); } catch (e) { /* застосує mbsTick */ }
  try { startRefresh_(ss); } catch (e) { /* чекліст оновиться завтра */ }
  return out.length ? ['Оновлено: ' + out.join('; ') + '. Увімкнені модулі не змінились.'] : ['Усе вже було.'];
}

/** Версія 13: нові стартові правила у вільні рядки «Правил» (ваші йдуть раніше й виграють), «отримувач» у «Де шукати». */
function stepRules13_(ss) {
  const add = rulesUpgrade13_(ss);
  return [add.length ? 'Додано стартових правил: ' + add.length + ' (' + add.filter((x, i, a) => a.indexOf(x) === i).join(', ') + ').' : 'Нових стартових правил не треба.',
    'Без правила: переказ між своїми рахунками, закриття плану й категорія за історією ставляться самі. «Де шукати: отримувач»: назва, IBAN чи ЄДРПОУ (меню «🧰 Ще → 🔎 Сирі дані Mono»).'];
}

/** Версія 15: «Старт» → «⚡ Швидке підключення» (стан і інструкція для ШІ); першою вкладкою, на виду. Модулі й дані не змінюються. */
function stepQuick15_(ss) {
  const out = [], old = ss.getSheetByName(START_OLD);
  if (old && !ss.getSheetByName(START_SHEET)) { old.setName(START_SHEET); out.push('«' + START_OLD + '» тепер «' + START_SHEET + '»'); }
  else if (old) { old.setName(START_OLD + ' (старий)'); old.hideSheet(); out.push('старий «' + START_OLD + '» сховано як «' + START_OLD + ' (старий)»'); }
  const sh = ss.getSheetByName(START_SHEET);
  if (!sh) { buildStart_(ss); out.push('аркуш «' + START_SHEET + '»'); }
  else {
    const r = sh.getRange(1, 1, Math.min(sh.getMaxRows(), START_ROWS + 5), Math.min(sh.getMaxColumns(), 4));
    r.clearContent(); r.clearDataValidations();
    startRefresh_(ss);
  }
  sheetsReorder_(ss);
  sheetsVisibility_(ss);
  if (PropertiesService.getDocumentProperties().getProperty('prot') !== 'off' && modOn_('backup')) { try { applyProtection_(ss); } catch (e) { /* захист: наступного разу */ } }
  return ['Оновлено: ' + out.join('; ') + '.', 'Відкрийте Gemini в таблиці (чи інший ШІ) і напишіть: «Прочитай аркуш «' + START_SHEET + '» і налаштуй зі мною таблицю».'];
}

/** Колонка T журналу вже з поверненнями (перший і останній рядок). */
function refundFormulaOk_(ss) {                                       // T з версії 33 інша (чернетки): ознака повернення
  return journalHas_(ss, JC.out, 'AND(N(O{r})<0,N(AH{r})>0)');
}

/** У першому й останньому рядку журналу формула колонки c містить mark ({r}: номер рядка)? Ознака кроку, коли формулу потім змінювали. */
function journalHas_(ss, c, mark) {
  const sh = ss.getSheetByName(JOURNAL), col = colNum_(c);
  return [J_FIRST, J_LAST].every(r => String(sh.getRange(r, col).getFormula()).indexOf(rowF_(mark, r)) >= 0);
}

/** Версія 33: формули S, T, J (чернетки з банку в «моїх»), «Комісії й відсотки банку» витратою. Ваші записи не змінюються. */
function stepDrafts33_(ss) {
  const sh = ss.getSheetByName(JOURNAL), fs = journalFormulas_();
  [JC.mineIn, JC.out, 'J'].forEach(c => {
    const rows = [];
    for (let r = J_FIRST; r <= J_LAST; r++) rows.push([rowF_(fs[c], r)]);
    setF_(sh.getRange(J_FIRST, colNum_(c), rows.length, 1), rows);
  });
  const fee = dictFeeSpend_(ss);
  return ['Чернетки з банку (без категорії, червоний «↔ переказ», «⏳ в обробці») тепер одразу в «моїх» сумою банку: гроші вже пішли чи прийшли, хоч ще не розібрано. ' +
    'Статистика категорій, як і раніше, чекає категорію.', fee ? '«Комісії й відсотки банку» тепер тип «Витрати» (група «📦 Інше»), не «Борги».' :
    '«Комісії й відсотки банку»: тип у «Довіднику» ваш, не змінювали.'];
}

/** Версія 34 вже є: формули періоду (AJ, AK, U, J, K), колонка N «Днів», рядки періоду на «Головному». */
function periodsOk_(ss) {
  const j = ss.getSheetByName(JOURNAL), days = ss.getSheetByName(DAYS_SHEET);
  if (j.getMaxColumns() < colNum_(JC.cross)) return false;
  return journalHas_(ss, JC.period, 'MAXIFS(') && journalHas_(ss, JC.cross, 'ISNUMBER(J{r})') && journalHas_(ss, JC.mineRun, '$AJ$') && journalHas_(ss, 'J', '$AJ$') &&
    journalHas_(ss, JC.forecast, 'TEXTJOIN(') && (!days || (days.getMaxColumns() >= DAYS_HEAD.length && String(days.getRange(DAYS_FIRST - 1, DAYS_HEAD.length).getValue()) ===
    DAYS_HEAD[DAYS_HEAD.length - 1])) && (!ss.getSheetByName(MAIN_SHEET) || mainHasLabel_(ss, MAIN_PER.key));
}

/**
 * Версія 34: «мої» від кожної зарплати до наступної. Журнал: AJ (період), AK (вхід у ліміт), U і J по періоду, K новий «Прогноз»,
 * кольори; «Налаштування» E5 (категорія зарплати); «Дні» (N, «мої» по періоду); «Головне» і шапка журналу. Ваші записи не змінюються.
 */
function stepPeriods34_(ss) {
  const sh = ensureSize_(ss.getSheetByName(JOURNAL), J_LAST, colNum_(J_SERVICE_LAST)), fs = journalFormulas_();
  [JC.period, JC.mineRun, 'J', JC.cross, JC.forecast].forEach(c => {
    const rows = [];
    for (let r = J_FIRST; r <= J_LAST; r++) rows.push([rowF_(fs[c], r)]);
    setF_(sh.getRange(J_FIRST, colNum_(c), rows.length, 1), rows);
  });
  sh.getRange(J_HEAD, colNum_(JC.period), 1, 2).setValues([[J_HEADERS.AJ, J_HEADERS.AK]]).setFontWeight('bold').setWrap(true);
  sh.getRange(JC.period + J_FIRST + ':' + JC.cross + J_LAST).setNumberFormat('dd.mm.yyyy');
  sh.hideColumns(colNum_(JC.period), 2);
  journalForecastLook_(sh);
  journalColors_(sh);
  let s = null;
  if (ss.getSheetByName(REG_SHEET)) { try { regBdaySync_(ss); s = regSalaries_(ss); } catch (e) { /* день і категорію зарплати поставить оновлення планів */ } }
  if (ss.getSheetByName(DAYS_SHEET)) buildDays_(ss);
  if (ss.getSheetByName(MAIN_SHEET)) buildMain_(ss);
  else if (headerIsNew_(ss)) journalHeader_(ss);
  const ch = ss.getSheetByName(CH_SHEET), k = CH_KEYS.indexOf('daysLeft'), key = chartsKeys_().find(x => x[0] === 'daysLeft');
  if (ch && k >= 0 && !chartsDataOld_(ss)) {                                            // «можна на день» на Charts: до зарплати, не до кінця місяця
    ch.getRange(k + 2, 1).setValue(key[1]);
    setF_(ch.getRange(k + 2, 2), [[chFill_(key[2])]]);
    try { dashRefresh_(ss); } catch (e) { /* плитки оновить наступне оновлення графіків */ }
  }
  const n = s ? s.filter(r => r.amt >= Math.round(s[0].amt * REG_SALARY_SHARE)).length : 0;
  return ['«Мої» тепер рахуються від кожної зарплати до наступної' + (n > 1 ? ' (зарплат на аркуші «' + REG_SHEET + '»: ' + n + ', тож і періодів на місяць ' + n + ')' : '') +
    '. Мінус старого періоду лишається в ньому як «з ліміту», новий період починається із зарплати: видно, коли саме ви входите в ліміт.' +
    (s && s.length ? '' : ' Зарплати на аркуші «' + REG_SHEET + '» ще немає, тож період поки що бюджетний місяць; додайте її з «так».'),
    'Статистика («Місяці», Charts, бюджети) лишається помісячною.',
    '«Прогноз (для планів)»: ▶ на рядку зарплати (новий період і з чим закрито попередній), ⛔ раз на день з тим, до якого дня розрив і що його закриє, ' +
    '«кінець періоду» на останньому плані перед зарплатою; червона лише сама клітинка. Легенда: примітка на заголовку «Прогнозу».',
    'Над «Прогнозом» (K1:K3): коли за планом увійдете в ліміт, касовий розрив і з чим закрито попередній період.'];
}

/** Версія 35 вже є: колонка «↔ Можна переносити» на «Регулярних», рядок «коли увійдете в ліміт» на «🔔 Сповіщення». */
function flexOk_(ss) {
  const reg = ss.getSheetByName(REG_SHEET), nt = ss.getSheetByName(NOTIFY_SHEET);
  const ntOk = !nt || nt.getRange(NT_FIRST, NT_ID_COL, Math.max(1, Math.min(nt.getMaxRows() - NT_FIRST + 1, NT.length + 5)), 1).getValues().some(r => String(r[0]) === 'm.limitIn');
  return (!reg || !regIsX_(reg) || regHasFlex_(reg)) && ntOk;
}

/** Версія 35: «↔ Можна переносити» (V) і сховані AQ…AR на «Регулярних», «🔔 Сповіщення» з новим рядком, плани (тижневі бюджети, порада). */
function stepFlex35_(ss) {
  const reg = ss.getSheetByName(REG_SHEET), out = [];
  if (reg && regIsX_(reg)) {
    regFlexColumn_(reg);
    out.push('На аркуші «' + REG_SHEET + '» нова колонка «' + REG_FLEX.head + '» (V): «так» / «ні», порожньо: таблиця вирішує сама (так: позика «я винен» чи «Повернення боргу», заощадження, ' +
      'розваги й подарунки, благодійність). Коли період «моїх» закінчується в мінусі, а наступний у плюсі, «Прогноз» пише на таких планах «↔ можна на дд.мм», ' +
      'а шапка журналу (K3): що саме перенести.');
  }
  if (ss.getSheetByName(NOTIFY_SHEET)) {
    buildNotify_(ss);
    out.push('«' + NOTIFY_SHEET + '»: окремий рядок «▲ Коли увійдете в ліміт» (з якого платежу «мої» за планом підуть у мінус і що перенести).');
  }
  try { if (modOn_('backup') && PropertiesService.getDocumentProperties().getProperty('prot') === 'on') applyProtection_(ss); } catch (e) { /* захист не критичний */ }
  if (reg && ss.getSheetByName(JOURNAL)) {
    const r = regPlansSync_(ss), b = r.budgets || { added: 0 };
    out.push('Бюджет на місяць (вид «' + RK.budget + '» на аркуші «' + REG_SHEET + '») тепер у прогнозі тижневими планами «' + BUD_TAG.trim() + '»: залишок бюджету ' +
      'ділиться на тижні до кінця місяця, витрати категорії його зменшують.' + (b.added ? ' Додано тижневих планів: ' + b.added + '.' : ''));
  }
  return out.length ? out : ['Нічого оновлювати: «' + REG_SHEET + '» ще немає.'];
}

/** Версія 36 вже є: правило «план» фарбує A…K. */
function planColorOk_(ss) {
  return ss.getSheetByName(JOURNAL).getConditionalFormatRules().some(r => {
    const b = r.getBooleanCondition && r.getBooleanCondition();
    return b && String(b.getCriteriaValues()[0]) === '=$M5=1' && r.getRanges().some(g => g.getA1Notation() === 'A' + J_FIRST + ':K' + J_LAST);
  });
}

/** Версія 36: кольори журналу заново (план синій усім рядком). Ваші записи й інші правила кольорів не змінюються. */
function stepPlanColor36_(ss) {
  journalColors_(ss.getSheetByName(JOURNAL));
  return ['Плани в журналі тепер сині всім рядком, разом із «Типом», «Моїми після операції» й «Прогнозом»: їх одразу видно серед фактів. ' +
    'Мінус у «Моїх після операції» лишається червоним, ⛔ розрив теж червоний.'];
}

/** Версія 37 вже є: AJ журналу, «Дні» (I), «Головне» (ключ періоду) і шапка «Регулярних» з новими умовами. */
function payActualOk_(ss) {
  const days = ss.getSheetByName(DAYS_SHEET), main = ss.getSheetByName(MAIN_SHEET), reg = ss.getSheetByName(REG_SHEET);
  if (ss.getSheetByName(JOURNAL).getMaxColumns() < colNum_(JC.period) || !journalHas_(ss, JC.period, PAY_ANY)) return false;
  if (days && String(days.getRange(DAYS_FIRST, 9).getFormula()).indexOf(PAY_ACTUAL) < 0) return false;
  if (main) {
    const at = main.getRange(1, 1, Math.min(main.getMaxRows(), 150), 1).getValues().findIndex(x => String(x[0]) === MAIN_PER.key);
    if (at >= 0 && String(main.getRange(at + 1, 2).getFormula()).indexOf(PAY_ACTUAL) < 0) return false;
  }
  return !reg || !regIsX_(reg) || !regHeaderNew_(ss) || String(reg.getRange(16, colNum_(RH.val)).getFormula()).indexOf('"<>' + T_IN + '"') >= 0;
}

/** Версія 37: період «моїх» лише від зарплати, що прийшла (журнал AJ, «Дні», «Головне», шапка); шапка «Регулярних» без надходжень у платежах. */
function stepPayActual37_(ss) {
  const sh = ensureSize_(ss.getSheetByName(JOURNAL), J_LAST, colNum_(J_SERVICE_LAST)), f = journalFormulas_()[JC.period], rows = [];
  for (let r = J_FIRST; r <= J_LAST; r++) rows.push([rowF_(f, r)]);
  setF_(sh.getRange(J_FIRST, colNum_(JC.period), rows.length, 1), rows);
  if (ss.getSheetByName(DAYS_SHEET)) buildDays_(ss);
  if (ss.getSheetByName(MAIN_SHEET)) buildMain_(ss);
  const reg = ss.getSheetByName(REG_SHEET), out = ['План зарплати на сьогодні більше не обнуляє «Мої зараз»: новий період починається, коли зарплата справді прийшла ' +
    '(з банку чи вашим записом). До того витрати сьогодні йдуть у старий період, а план зарплати й плани після неї рахуються вже в новому (прогноз).'];
  if (reg && regIsX_(reg) && regHeaderNew_(ss)) {
    regHeader_(ss);
    out.push('Шапка «' + REG_SHEET + '»: «Цей місяць · ще», «найближчий» і «30 днів» рахують лише платежі, без зарплати й інших надходжень.');
  }
  return out;
}

/** Версія 43: заголовок R «Лишилось» уже з підказкою про звірку з банком? (Немає «Регулярних» чи стара будова: нічого робити.) */
function regBankHeadOk_(ss) {
  const sh = ss.getSheetByName(REG_SHEET);
  return !sh || !regIsX_(sh) || String(sh.getRange(REG_HEAD, colNum_(RC.left)).getValue()) === REG_X_COLS[7];
}

/** Версія 43: заголовок і примітка R «Лишилось» (звірка з банком, 37_Debts.gs), примітка L «Сума всього». */
function stepBankLeft43_(ss) {
  const sh = ss.getSheetByName(REG_SHEET), out = [];
  if (!sh || !regIsX_(sh)) return out;
  sh.getRange(REG_HEAD, colNum_(RC.left)).setValue(REG_X_COLS[7]).setNote(REG_LEFT_NOTE);
  sh.getRange(REG_HEAD, colNum_(RC.total)).setNote(REG_TOTAL_NOTE);
  out.push('«' + REG_SHEET + '», R «Лишилось»: не сходиться з банком, впишіть сюди суму «Залишилось сплатити» з застосунку банку (звірка). ' +
    'Далі скрипт віднімає лише нові платежі; стерли клітинку: знову розрахунок з журналу.');
  return out;
}

/** Формула «Головного» (B) за підписом ('' якщо немає). */
function mainFormula_(ss, label) {
  const sh = ss.getSheetByName(MAIN_SHEET);
  if (!sh) return '';
  const v = sh.getRange(1, 1, Math.min(Math.max(sh.getLastRow(), 1), 120), 1).getValues(), i = v.findIndex(r => String(r[0]) === label);
  return i < 0 ? '' : String(sh.getRange(i + 1, 2).getFormula() || '');
}

/** Версія 45: що вже нове (кожна частина окремо, щоб крок робив лише потрібне). */
function forecast45Parts_(ss) {
  const ch = ss.getSheetByName(CH_SHEET), ck = ss.getSheetByName(CHECK_SHEET), d = ss.getSheetByName(DICT_SHEET);
  const k = CH_KEYS.indexOf('perDay'), nof = ck ? ck.getRange(CHECK_FIRST, 1, Math.max(1, ck.getLastRow() - CHECK_FIRST + 1), 2).getFormulas() : [];
  const lab = ck ? ck.getRange(CHECK_FIRST, 1, nof.length, 1).getValues().map(r => String(r[0])) : [];
  return {
    main: !ss.getSheetByName(MAIN_SHEET) || (mainFormula_(ss, MAIN_MON.key) === '=EOMONTH(TODAY(),-1)+1' && mainFormula_(ss, 'Можна на день').indexOf(',MIN(') > 0 &&
      mainFormula_(ss, 'Чернеток чекають підтвердження').indexOf('COUNTIFS(') > 0),
    dict: !d || !headerIsNew_(ss) || String(d.getRange('N' + D_FIRST).getFormula()).indexOf('WEEKDAY(') > 0,
    charts: !ch || chartsDataOld_(ss) || String(ch.getRange(k + 2, 2).getFormula()).indexOf('MATCH("Можна на день"') > 0,
    check: !ck || lab.indexOf(CHECK_NOF) < 0 || String(nof[lab.indexOf(CHECK_NOF)][1]).indexOf('"' + CAT_OWN_MOVE + '"') > 0,
  };
}
function forecastOk45_(ss) { const p = forecast45Parts_(ss); return p.main && p.dict && p.charts && p.check; }

/**
 * Версія 45 (0.5.21): «Головне» (можна на день з планами, календарний місяць, без причини, чернетки) і шапка журналу з «Довідником» M…R
 * (норма до кінця тижня), ключі «Даних графіків» (можна на день, місяць «моїх»), «Перевірка». Ваші дані не змінюються.
 */
function stepForecast45_(ss) {
  const out = [], p = forecast45Parts_(ss);
  if (!p.main) {
    buildMain_(ss);                                                       // формули за підписами; рядки на своїх місцях; шапка й «Довідник» M…R теж
    out.push('Шапка журналу, G1:H1: «місяць: бракує / вільно ≈ … ₴/день» тепер за календарний місяць (з 1-го по останнє число, за датою операції), ' +
      'а не за бюджетним місяцем від зарплати до зарплати. Те саме на «' + DASH_SHEET + '» і «' + MOB_SHEET + '»: плитка «мої до кінця місяця».',
      '«Можна на день» (Telegram, «' + DASH_SHEET + '», радник Gemini) тепер з планами до зарплати: плани більші за «мої», то 0, а не «мої» ÷ днів.',
      '«З ліміту без причини»: лише факти цього місяця, без чернеток і давніх місяців. «🏦 Чернеток» у шапці: від старту обліку («' + SETTINGS_SHEET + '», B4).');
  } else if (!p.dict) journalHeader_(ss);
  if (!p.main || !p.dict) out.push('«Швидше норми» (шапка, «Стан» бюджету, Telegram): проти норми до кінця цього тижня, як тижневі плани бюджету, ' +
    'тож закупівля на тиждень на початку тижня вже не тривога.');
  if (!p.charts) {
    const ch = ss.getSheetByName(CH_SHEET), keys = chartsKeys_();
    ['perDay', 'mineMonth', 'spentMine', 'planOut', 'mineEnd'].forEach(name => {
      const i = CH_KEYS.indexOf(name), key = keys.find(x => x[0] === name);
      ch.getRange(i + 2, 1).setValue(key[1]);
      setF_(ch.getRange(i + 2, 2), [[chFill_(key[2])]]);
    });
    if (p.main) out.push('«' + DASH_SHEET + '» і «' + MOB_SHEET + '»: «можна на день» з планами до зарплати, «мої до кінця місяця» за календарний місяць.');
  }
  if (!p.check) {
    buildCheck_(ss);
    out.push('«' + CHECK_SHEET + '», «Рядки журналу без формул»: «' + CAT_OWN_MOVE + '» (у них «Тип» порожній навмисно) більше не рахуються, тож щоранку ' +
      'немає хибного «🔧 Самоперевірка: є зауваження». Старі чернетки: від старту обліку.');
  }
  if (out.length && ss.getSheetByName(REG_SHEET) && ss.getSheetByName(JOURNAL)) { try { regPlansSync_(ss); } catch (e) { /* «Стан» бюджетів оновить розклад */ } }
  return out;
}

/** Позначка формули L версії 44: рядок з банку (є сума B, номер і сума банку) йде в залишок картки сумою банку. */
const L_BANK_MARK = 'AND(B{r}<>"",Y{r}<>"",AA{r}<>"")';

/** Версія 44: нова L, рядок картки на «Місяцях» нинішньою формулою, пропущені повернення вже шукали (позначка документа). */
function moneyOk44_(ss) {
  return (!ss.getSheetByName(JOURNAL) || journalHas_(ss, JC.signed, L_BANK_MARK)) && monthsCardOk_(ss) &&
    PropertiesService.getDocumentProperties().getProperty('refund_fix') === '1';
}

/** Версія 44: L у всіх рядках журналу, «На картці на кінець місяця» на «Місяцях», пропущені повернення за журналом «Банк». */
function stepMoney44_(ss) {
  const out = [], j = ss.getSheetByName(JOURNAL), redo = [];
  if (j && !journalHas_(ss, JC.signed, L_BANK_MARK)) {
    const f = journalFormulas_()[JC.signed], rows = [];
    for (let r = J_FIRST; r <= J_LAST; r++) rows.push([rowF_(f, r)]);
    setF_(j.getRange(J_FIRST, colNum_(JC.signed), rows.length, 1), rows);
    out.push('Журнал, L: рядок з банку тепер іде в залишок картки сумою банку, якого б типу не був. Раніше банка «На %» чи відкладення з типом ' +
      '«Резерв» мали там нуль, а один переказ на два плани лише першу частину, тож «На картці» до наступної контрольної точки не сходилось з банком, ' +
      'а «Перевірка» наступного дня показувала розбіжність.');
  }
  if (!monthsCardOk_(ss) && monthsCardFix_(ss)) {
    out.push('«' + MONTHS_SHEET + '», «' + M_CARD_LABEL + '»: місяці до першої контрольної точки рахуються назад від неї, а не від нуля, ' +
      'тож борг на кінець цих місяців тепер як у банку.');
    const cp = ss.getSheetByName(CP_SHEET), tz = ss.getSpreadsheetTimeZone();
    const first = cp ? cp.getRange(CP_FIRST, 1, CP_LAST - CP_FIRST + 1, 2).getValues().filter(r => r[0] !== '' && r[1] !== '' && r[1] !== null)
      .map(r => dateKey_(r[0], tz).slice(0, 7)).filter(k => /^\d{4}-\d\d$/.test(k)).sort()[0] : '';
    historyMonths_(ss).forEach(m => { if (first && m < first) redo.push(m); });
  }
  if (j) {
    const rf = refundRepair_(ss);
    if (rf.n) {
      out.push('↩ Дописано повернень «Скасування … в обробці», які імпорт пропустив, бо покупка прийшла тим самим імпортом (імпорт історії): ' + rf.n +
        ' на ' + money_(rf.sum) + '. Витрати їхніх категорій за ' + rf.months.map(ymName_).join(', ') + ' на стільки менші.');
      const had = historyMonths_(ss);
      rf.months.forEach(m => { if (had.indexOf(m) >= 0 && redo.indexOf(m) < 0) redo.push(m); });
    }
  }
  if (redo.length) out.push('«' + HISTORY_SHEET + '» має старі цифри за ' + redo.sort().map(ymName_).join(', ') + ': перезапишіть ' + (redo.length > 1 ? 'їх' : 'його') +
    ' з меню «🧰 Ще → 📚 Записати місяць в «Історію»…».');
  PropertiesService.getDocumentProperties().setProperty('refund_fix', '1');
  return out;
}

/** Місяці, уже записані в «Історію місяців» ('рррр-мм'). */
function historyMonths_(ss) {
  const h = ss.getSheetByName(HISTORY_SHEET), last = h ? h.getLastRow() : 0;
  return last >= H_FIRST ? h.getRange(H_FIRST, 1, last - H_FIRST + 1, 1).getValues().map(r => String(r[0]).trim()).filter(x => /^\d{4}-\d\d$/.test(x)) : [];
}

/** Версія 42: формула L (перекази між своїми з банку в залишку картки), перекидання для грейсу в журналі, рядок «Комісія за грейс», плани. */
function stepGraceTrips42_(ss) {
  const out = [], j = ss.getSheetByName(JOURNAL);
  if (!j) return out;
  const f = journalFormulas_()[JC.signed], rows = [];
  for (let r = J_FIRST; r <= J_LAST; r++) rows.push([rowF_(f, r)]);
  setF_(j.getRange(J_FIRST, colNum_(JC.signed), rows.length, 1), rows);
  out.push('Журнал, L: перекази між своїми з банку тепер у залишку картки (грейс бачить погашення).');
  let g = null;
  try { g = graceTripsSync_(ss); } catch (e) { /* наступного імпорту */ }
  if (g && g.trips) out.push('Перекидання для грейсу (з ліміту на свою картку й назад): ' + g.trips + (g.fee ? ', комісія ' + money0_(g.fee) : '') +
    '. Обидва рядки кожного тепер «' + CAT_OWN_MOVE + '», а не червоні «уточніть»; у «мої» йде лише комісія.');
  else if (g && g.own) out.push('Перекази між своїми картками (за описом банку): ' + g.own + ' рядків стали «' + CAT_OWN_MOVE + '».');
  (g ? g.closed : []).forEach(x => out.push('✓ План виконано: ' + x));
  if (ss.getSheetByName(REG_SHEET)) {
    try { const r = regPlansSync_(ss), t = graceRowText_(r.grace); if (t) out.push(t); } catch (e) { /* плани поставить розклад */ }
  }
  return out;
}

/** Версія 41: «Головне» (рядки місяця) і шапка журналу заново; рядок «Комісія за грейс» на «Регулярних»; плани одразу. */
function stepMonthGrace41_(ss) {
  const out = [], j = ss.getSheetByName(JOURNAL);
  if (j) {                                                                // «Прогноз» (K): рядки до старту обліку без «▶ новий період»
    const f = journalFormulas_()[JC.forecast], rows = [];
    for (let r = J_FIRST; r <= J_LAST; r++) rows.push([rowF_(f, r)]);
    setF_(j.getRange(J_FIRST, colNum_(JC.forecast), rows.length, 1), rows);
  }
  try { sheetsReorder_(ss); sheetsVisibility_(ss); } catch (e) { /* порядок вкладок не критичний */ }
  if (ss.getSheetByName(MAIN_SHEET) && !mainHasLabel_(ss, MAIN_MON.tot)) {
    buildMain_(ss);
    out.push('Шапка журналу, G1:H1: «Грудень: бракує / вільно ≈ … ₴/день» за весь бюджетний місяць (усі зарплати місяця мінус усе витрачене й заплановане), ' +
      'а не до наступної зарплати. Період до зарплати лишається в K1 і «Прогнозі».');
  }
  // нова порожня таблиця: рядка не додаємо (прикладів і так досить); таблиця вже з записами (оновлення): додаємо
  const used = !!ss.getSheetByName(JOURNAL) && readJournal_(ss).some(o => !o.blank && !isPlan_(o.e));
  const added = used && graceRuleAdd_(ss);
  if (ss.getSheetByName(REG_SHEET)) PropertiesService.getDocumentProperties().setProperty('grace_rule', '1');   // видалите рядок: крок його не поверне
  if (added) {
    out.push('«' + REG_SHEET + '»: рядок «' + GRACE_RULE + '»: комісія, якщо борг на грейсі закривати переказами з ліміту (шапка, J2), на строк грейсу, щомісяця. ' +
      'Суму й «З» ставить скрипт; не потрібна: «ні».');
    try { regPlansSync_(ss); } catch (e) { /* плани поставить розклад */ }
  }
  return out;
}

/** Версія 40: рядки «Налаштувань» B37, B38 і причини одразу (останні 40 днів). */
function stepReasons40_(ss) {
  const out = settingsReasonsUpgrade_(ss);
  let n = 0;
  try { if (ss.getSheetByName(JOURNAL)) n = reasonsSync_(ss); } catch (e) { /* поставить розклад */ }
  out.push('Причина «з ліміту» тепер ставиться сама в порожню H (ваші причини не змінюються)' + (n ? ': поставлено ' + n + ' за останні ' + REASON_DAYS + ' днів' : '') + '.');
  return out;
}

/** Версія 39 зроблена: статус «☑ план виконано» (M = 3) в журналі й аркуш «📏 План і факт». */
function planDoneOk_(ss) {
  return journalHas_(ss, JC.state, '"' + STATUS_DONE + '"') && journalHas_(ss, JC.period, '"<>' + J_DONE_M + '"') && !!ss.getSheetByName(PF_SHEET);
}

/**
 * Версія 39: журнал (M: «☑ план виконано» = 3; J і K порожні; AJ: зарплатою не буває; сірий колір; статус у списку E), «Дні» й «Головне»
 * (період «моїх» без виконаних планів), аркуш «📏 План і факт», рядок «📏 План і факт» на «🔔 Сповіщеннях»; плани одразу.
 */
function stepPlanDone39_(ss) {
  const sh = ensureSize_(ss.getSheetByName(JOURNAL), J_LAST, colNum_(J_SERVICE_LAST)), fs = journalFormulas_();
  [JC.state, 'J', JC.forecast, JC.period].forEach(c => {
    const rows = [];
    for (let r = J_FIRST; r <= J_LAST; r++) rows.push([rowF_(fs[c], r)]);
    setF_(sh.getRange(J_FIRST, colNum_(c), rows.length, 1), rows);
  });
  sh.getRange('E' + J_FIRST + ':E' + J_LAST).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(STATUSES).setAllowInvalid(true).build());
  if (ss.getSheetByName(DAYS_SHEET)) buildDays_(ss);
  if (ss.getSheetByName(MAIN_SHEET)) buildMain_(ss);
  journalColors_(sh);                                                     // після «Головного» (воно ставить кольори шапки першими)
  const had = !!ss.getSheetByName(PF_SHEET);
  if (!had) {
    buildPlanFact_(ss);
    if (PropertiesService.getDocumentProperties().getProperty('prot') === 'on') { try { applyProtection_(ss); } catch (e) { /* захист поставить крок 4 */ } }
  }
  if (ss.getSheetByName(NOTIFY_SHEET)) buildNotify_(ss);
  if (ss.getSheetByName(REG_SHEET)) { try { regPlansSync_(ss); } catch (e) { /* плани оновить розклад */ } }
  else { try { pfSync_(ss); } catch (e) { /* аркуш оновить розклад */ } }
  return ['Виконаний регулярний план більше не зникає: лишається на своїй даті сірим рядком «' + STATUS_DONE + '» (у коментарі дата й сума факту), ' +
    'а факт з банку окремим рядком. У «мої», прогноз і статистику виконаний план не йде.',
    (had ? 'Аркуш «' : 'Новий аркуш «') + PF_SHEET + '»: де факт розійшовся з планом за місяцями, категоріями й правилами (₴, %, раніше чи пізніше) і порада, ' +
    'яку суму чи день поставити. 1-го числа те саме коротко в Telegram (вимкнути: «' + NOTIFY_SHEET + '»).',
    'Оплата раніше за дату плану закриває план усього його місяця; «Погашення наступного платежу X» закриває найближчий план X; ' +
    'назва рядка «Регулярних» у коментарі закриває саме його план.'];
}

/** Версія 38 зроблена: «Прогноз» (K) показує підказку плану з Z. */
function planMatchOk_(ss) {
  const sh = ss.getSheetByName(JOURNAL);
  return sh.getMaxColumns() >= colNum_(JC.forecast) && journalHas_(ss, JC.forecast, 'LEFT(Z{r},5)');
}

/**
 * Версія 38: K з підказкою «💡 схоже, вже сплачено»; «Назва в банку» (N) і для звичайних платежів; рядки боргів «наступного платежу X»
 * (так назву брав старий імпорт з «Погашення наступного платежу X») стають «X» разом з коментарями журналу; плани й підказки оновлено.
 */
function stepPlanMatch38_(ss) {
  const sh = ss.getSheetByName(JOURNAL), f = journalFormulas_()[JC.forecast], rows = [];
  for (let r = J_FIRST; r <= J_LAST; r++) rows.push([rowF_(f, r)]);
  setF_(sh.getRange(J_FIRST, colNum_(JC.forecast), rows.length, 1), rows);
  const out = ['Плани «Регулярних» закриваються й тоді, коли ви платите одразу після зарплати (раніше за дату плану, та сама сума), ' +
    'відомому отримувачу за будь-якої суми (його запам\'ятає «Назва в банку», колонка ' + RC.bank + '), частинами (решта лишається планом), одним переказом ' +
    'на два плани чи переказом на свою картку. Не впевнено: «💡 схоже, вже сплачено» в «Прогнозі» плану й підказка в чернетці.'];
  const reg = ss.getSheetByName(REG_SHEET);
  if (reg && regIsX_(reg)) {
    reg.getRange(REG_HEAD, colNum_(RC.bank)).setValue(REG_X_COLS[3]);
    const names = partsRename38_(ss);
    if (names.length) out.push('Борги з назвою «наступного платежу …» перейменовано: ' + names.join(', ') + ' (і в журналі).');
  }
  if (reg) { try { regPlansSync_(ss); } catch (e) { /* плани оновить розклад */ } }
  return out;
}

/**
 * Версія 46 (0.5.21): що зробити. backs: рядки «Повернення платежу X» з банку без тегу боргу, для яких знайшовся платіж з тегом
 * ([{ o, pay }]); renames: рядки боргу «наступного платежу X», коли «X» уже є ([{ i, old, nw, bank }]).
 */
function parts46Todo_(ss) {
  const out = { backs: [], renames: [] }, j = ss.getSheetByName(JOURNAL), reg = ss.getSheetByName(REG_SHEET);
  if (j) {
    const rows = readJournal_(ss), taken = {};
    rows.forEach(o => {
      const desc = String(o.bank && o.bank[1] || ''), pb = partsBackOf_(desc), abs = Math.abs(Number(o.bank && o.bank[2]) || 0);
      if (!pb || o.blank || !o.key || !(Number(o.bank[2]) > 0) || isPlan_(o.e) || isDone_(o.e) || String(o.d).indexOf(REG_TAG) === 0) return;
      const pay = partsPaidRow_(rows, pb.shop, abs, o.key, taken);
      if (!pay || String(pay.d).indexOf(REG_TAG) !== 0) return;
      taken[pay.row] = 1;
      out.backs.push({ o: o, pay: pay, abs: abs });
    });
  }
  if (reg && regIsX_(reg)) {
    const n = REG_LAST - REG_FIRST + 1, v = reg.getRange(REG_FIRST, 1, n, REG_IN_N).getValues(), names = v.map(r => String(r[0]).trim());
    v.forEach((r, i) => {
      const old = names[i];
      if (!old || REG_DEBT_KINDS.indexOf(regKind_(r[10])) < 0 || !PARTS_NEXT_RE.test(old)) return;
      const base = old.replace(PARTS_NEXT_RE, '').trim();
      if (!base || names.indexOf(base) < 0) return;                            // «X» немає: це перейменовує крок 38
      const nw = partsName_(base, names.map(x => ({ name: x })));
      names[i] = nw;
      out.renames.push({ i: i, old: old, nw: nw, bank: PARTS_NEXT_RE.test(String(r[13]).trim()) ? String(r[13]).trim().replace(PARTS_NEXT_RE, '').trim() : '' });
    });
  }
  return out;
}
function partsOk46_(ss) { const t = parts46Todo_(ss); return !t.backs.length && !t.renames.length; }

/** Версія 46: виправити повернення платежів частинами й перейменувати «наступного платежу X» у «X (2)» (теги журналу й звірка з банком теж). */
function stepParts46_(ss) {
  const t = parts46Todo_(ss), out = [], j = ss.getSheetByName(JOURNAL);
  if (t.backs.length) {
    t.backs.forEach(x => {
      const tagTxt = String(x.pay.d).split(' · ')[0], rest = String(x.o.d).replace(new RegExp('^' + REFUND_NOTE + '(?: · |$)'), '');
      j.getRange(x.o.row, 2, 1, 3).setValues([[-x.abs, x.pay.c || CAT_PARTS, [tagTxt, PARTS_BACK_NOTE + ' за ' + dd_(x.pay.key), rest].filter(Boolean).join(' · ')]]);
    });
    out.push('«Повернення платежу …» (Mono скасував платіж частинами): тепер у категорії й з тегом того платежу, мінусом, тож місяць боргу знову не сплачено, ' +
      'а витрати категорій не роздвоєні. Виправлено: ' + t.backs.map(x => dd_(x.o.key) + ' ' + money0_(x.abs) + ' (' + planRuleOf_(x.pay.d) + ')').join(', ') + '.');
  }
  if (t.renames.length) {
    const reg = ss.getSheetByName(REG_SHEET), map = {}, dp = PropertiesService.getDocumentProperties(), all = regBankAll_(dp);
    let moved = false;
    t.renames.forEach(x => {
      reg.getRange(REG_FIRST + x.i, 1).setValue(x.nw);
      if (x.bank) reg.getRange(REG_FIRST + x.i, colNum_(RC.bank)).setValue(x.bank);
      map[x.old] = x.nw;
      if (all[x.old]) { all[x.nw] = all[x.old]; delete all[x.old]; moved = true; }   // звірка з банком за назвою: переносимо
    });
    if (moved) dp.setProperty(REG_BANK_KEY, JSON.stringify(all));
    if (j) regRenameTags_(j, map);
    out.push('Друга покупка в тому ж магазині: ' + t.renames.map(x => '«' + x.old + '» → «' + x.nw + '»').join(', ') +
      ' (теги в журналі' + (moved ? ' і звірка з банком' : '') + ' теж). Далі платежі частинами розходяться між такими рядками за сумою платежу.');
  }
  if (out.length && ss.getSheetByName(REG_SHEET)) { try { regPlansSync_(ss); } catch (e) { /* «Сплачено» й «Лишилось» оновить розклад */ } }
  return out;
}

/** Версія 47: «💰 Накопичення» на «Регулярних» на місці (або «Регулярних» нової будови немає). */
function savingsOk47_(ss) { const sh = ss.getSheetByName(REG_SHEET); return !sh || !regIsX_(sh) || savingsOk_(sh); }

/**
 * Версія 47 (B-10, B-31, B-18, B-26): блок «💰 Накопичення»; чернетки своїх банок і депозиту → накопичення (зняття мінусом); рядок «Депозит»,
 * якщо в журналі є депозит; підказки «схоже, вже сплачено» за новими правилами (синхронізація планів). → рядки звіту
 */
function stepSavings47_(ss) {
  const out = [], sh = ss.getSheetByName(REG_SHEET), x = !!sh && regIsX_(sh);
  if (x && !savingsOk_(sh)) {
    savingsBuild_(sh);
    out.push('«' + REG_SHEET + '»: під лімітами «💰 Накопичення» (' + RS.name + SAV_HEAD + ':' + RS.upd + SAV_TOTAL + '). Банки Mono з\'являться самі з наступним ' +
      'імпортом (скільки зараз і ціль з Mono); депозит та інше впишіть самі. Банка не потрібна: «' + SAV_OFF + '» у колонці «Де».');
  }
  if (!ss.getSheetByName(JOURNAL)) return out;
  const r = draftsRecatDo_(ss, true);
  if (r.saves) out.push('🫙 Свої банки й депозит у чернетках: ' + r.saves + ' (поповнень ' + r.ins + ', знять ' + r.outs + '): тепер накопичення, не витрата й не «уточніть»; ' +
    'зняття мінусом, гроші повертаються в «мої». Чужі банки (благодійні, друзів) лишились: оберіть категорію самі.');
  if (x && readJournal_(ss).some(o => o.bank && o.bank[0] && (saveOf_(o.bank[1]) || {}).dep) && savingsSync_(ss, null, { dep: true }).dep)
    out.push('💰 У журналі є депозит: рядок «' + SAV_DEP_NAME + '» у «Накопиченнях», скільки на ньому впишіть самі (' + RS.now + ').');
  if (sh) { try { regPlansSync_(ss); } catch (e) { /* підказки на планах оновить розклад */ } }
  return out;
}

/** Версія 48 (B-21, B-23, B-22): службові AJ, AK «Регулярних» з чернетками; план на «Місяцях» з місяця старту чи «З» бюджету; тижні бюджетів заново. */
function stepBudgets48_(ss) {
  const out = [];
  if (!regBudSpentOk_(ss) && regBudSpentFix_(ss))
    out.push('«' + REG_SHEET + '», шапка «🛒 Бюджети»: витрачене за тиждень і місяць тепер з чернетками з банку, як «Стан» бюджету й шапка журналу.');
  if (!monthsPlanOk_(ss) && monthsPlanFix_(ss))
    out.push('«' + MONTHS_SHEET + '»: план категорії з місяця «Старту обліку» («' + SETTINGS_SHEET + '», B4) і з місяця «З» бюджету на «' + REG_SHEET +
      '»; раніше 0, а не план у кожному місяці року («Рік: план» теж).');
  const reg = ss.getSheetByName(REG_SHEET);
  if (reg && ss.getSheetByName(JOURNAL)) {
    let n = 0;
    try { n = regList_(ss).filter(r => r.budget && r.on).length; regPlansSync_(ss); } catch (e) { /* тижні перерахує розклад */ }
    if (n) out.push('Тижневі плани бюджетів (' + n + ') перераховано: разом бюджет мінус витрачене цього місяця, як «лишилось» у «Стані».');
  }
  return out;
}

/** Версія 49: K журналу показує «✎» (ваша сума чи дата синього плану), «Усі» на «charts_mob» без #ERROR!. */
function smallOk49_(ss) {
  return mobAllBad_(ss).length === 0 && (!ss.getSheetByName(JOURNAL) || journalHas_(ss, JC.forecast, '"' + PLAN_OWN.trim() + '"'));
}

/** Версія 49 (блок 5.7): «Прогноз» (K) з підказкою «✎», «Усі» на «charts_mob», «Шаблон: версія», AD старих рядків на зміни ліміту. */
function stepSmall49_(ss) {
  const out = [], j = ss.getSheetByName(JOURNAL);
  if (j && !journalHas_(ss, JC.forecast, '"' + PLAN_OWN.trim() + '"')) {
    const f = journalFormulas_()[JC.forecast], rows = [];
    for (let r = J_FIRST; r <= J_LAST; r++) rows.push([rowF_(f, r)]);
    setF_(j.getRange(J_FIRST, colNum_(JC.forecast), rows.length, 1), rows);
    try { j.getRange(J_HEAD, colNum_(JC.forecast)).setNote(K_NOTE); } catch (e) { /* легенда не критична */ }
    out.push('Журнал: синій план, у якому ви змінили суму чи дату, більше не повертається до «Регулярних»: ваше лишається на цей місяць, доки не зміните ' +
      'саме правило, а «Прогноз» (K) показує «✎ ваша сума на цей місяць; на «Регулярних» …». Текст, дописаний до коментаря плану після « · », теж лишається.');
  }
  const m = mobAllFix_(ss);
  if (m) out.push('«' + MOB_SHEET + '», «Непомітні витрати»: рядок «Усі» без #ERROR! (у формулі був зайвий «=»).');
  try { if (settingsVersionSync_(ss)) out.push('«' + SETTINGS_SHEET + '», B9 «Шаблон: версія»: ' + TEMPLATE_VERSION + ' (тепер оновлюється з кожною версією).'); } catch (e) { /* наступного разу */ }
  if (j) {
    const r = adLimitFix_(ss);
    if (r.n) out.push('Журнал, «Банк: залишок після операції» (AD): у старих рядках виправлено зсув на зміни кредитного ліміту (' +
      r.jumps.slice(0, 8).map(x => dd_(x[0]) + ' ' + (x[1] > 0 ? '+' : '−') + money0_(Math.abs(x[1]))).join(', ') + (r.jumps.length > 8 ? ' …' : '') +
      '), рядків: ' + r.n + '. Раніше там був залишок банку мінус нинішній ліміт; нові операції пишуться з лімітом на час операції. На цифри таблиці AD не впливає.');
  }
  return out;
}

/** Рядок заголовка таблиці на «🔔 Сповіщеннях» за колонкою «Графік» (до версії 58 він був 4-й); немає: 0. */
function ntHeadRow_(sh) {
  return !sh || sh.getMaxColumns() < NT_PIC_COL ? 0 : sh.getRange(1, NT_PIC_COL, NT_FIRST, 1).getValues().findIndex(r => String(r[0]) === NT_COLS[NT_PIC_COL - 1]) + 1;
}
/** Версія 50: «🔔 Сповіщення» вже з колонкою «Графік». */
function picsOk50_(ss) { return ntHeadRow_(ss.getSheetByName(NOTIFY_SHEET)) > 0; }

/** Версія 50 (0.5.22): колонка «Графік» на «🔔 Сповіщеннях». Ваші «так» / «ні» й умови лишаються; журнал і цифри не міняються. */
function stepPics50_(ss) {
  buildNotify_(ss);
  try { if (modOn_('backup') && PropertiesService.getDocumentProperties().getProperty('prot') === 'on') applyProtection_(ss); } catch (e) { /* захист не критичний */ }
  return ['Після тексту сповіщення тепер приходить відповідний графік картинкою, окремим тихим повідомленням. ' + NT.filter(x => x.pics).map(x => x.name + ': ' + tgpWhat_(x.id)).join('; ') + '.',
    '«' + NOTIFY_SHEET + '»: нова колонка «' + NT_COLS[NT_PIC_COL - 1] + '», «' + MOD_NO + '» прибирає картинку з цього сповіщення. Подивитись усі графіки одразу: ' +
    'меню «🧰 Ще → 📨 Telegram зараз → 🖼 Графіки (перевірка)».'];
}

/** Версія 51: «📏 План і факт» уже з вибором у колонці «Графік», підказка колонки нова (про графік дня в ранковому). */
function picsOk51_(ss) {
  const sh = ss.getSheetByName(NOTIFY_SHEET), c = ntConf_(ss).planfact, head = ntHeadRow_(sh);
  if (!sh || !c || !head) return false;
  const v = String(sh.getRange(c.row, NT_PIC_COL).getValue());
  return (v === MOD_YES || v === MOD_NO) && String(sh.getRange(head, NT_PIC_COL).getNote()).indexOf('щодня інший') >= 0;
}

/** Версія 51 (0.5.23): свої графіки на кожне сповіщення. На аркуші: «Графік» і для «📏 План і факт», нова підказка колонки. Ваші «так» / «ні» лишаються. */
function stepPics51_(ss) {
  buildNotify_(ss);
  NT_CACHE_ = null;
  try { if (modOn_('backup') && PropertiesService.getDocumentProperties().getProperty('prot') === 'on') applyProtection_(ss); } catch (e) { /* захист не критичний */ }
  return ['Графіки в Telegram тепер свої в кожного сповіщення. ' + NT.filter(x => x.pics).map(x => x.name + ': ' + tgpWhat_(x.id)).join('; ') + '.',
    'Картинки в новому вигляді: більші підписи, легенда вгорі, вісь у тисячах; головні цифри стоять у підписі під картинкою. Подивитись усі одразу: ' +
    'меню «🧰 Ще → 📨 Telegram зараз → 🖼 Графіки (перевірка)». Вимикач той самий: «' + NOTIFY_SHEET + '», колонка «' + NT_COLS[NT_PIC_COL - 1] + '».'];
}

/** Версія 53: формули «з моїх» / «з ліміту» з поверненнями; лічильник «без причини» на «Головному» лише для витрат. */
const V_BACK_MARK = 'T{r}-MAX(T{r},MIN(0,', MAIN_NOREASON = 'З ліміту без причини (рядків)';
function limitOk53_(ss) {
  const m = ss.getSheetByName(MAIN_SHEET), i = m ? mainRowOf_(m, MAIN_NOREASON) : 0;
  return journalHas_(ss, JC.fromMine, V_BACK_MARK) && journalHas_(ss, JC.limitWhy, 'N(W{r})=0') && (!i || String(m.getRange(i, 2).getFormula()).indexOf('">0"') >= 0);
}
/** Рядок показника на «Головному» за підписом; немає: 0. */
function mainRowOf_(m, label) {
  const i = m.getRange(1, 1, Math.min(Math.max(m.getLastRow(), 1), 150), 1).getValues().findIndex(r => String(r[0]) === label);
  return i + 1;
}

/** Версія 53 (0.5.26: B-36, B-44, B-45, B-46). Ваші суми й категорії, які ви обрали самі, не змінюються. */
function stepMine53_(ss) {
  const out = [], dp = PropertiesService.getDocumentProperties(), sh = ss.getSheetByName(JOURNAL);
  const one = x => dd_(x.key) + ' ' + money0_(x.abs) + ' «' + x.desc + '»', list = (a, k) => a.slice(0, k).map(one).join('; ') + (a.length > k ? '; … ще ' + (a.length - k) : '');
  const own = ownRepair_(ss), head = [];
  if (own.put.length) head.push('Гроші з ваших рахунків, яких немає в таблиці, тепер у «моїх» («' + CAT_FROM_OWN + '»): ' + list(own.put, 8) + ', разом ' + money0_(own.put.reduce((s, x) => s + x.abs, 0)) +
    '. Досі «мої» їх не бачили, хоч переказ на таку картку рахувався витратою.');
  if (own.ask.length) head.push('💡 Круглі суми лишив «між своїми», не в «моїх»: ' + list(own.ask, 6) + '. Це ваші гроші? Оберіть «' + CAT_FROM_OWN + '». Розстрочка чи позика: «' + CAT_LOAN_IN +
    '» і рядок боргу на «' + REG_SHEET + '».');
  if (head.length) out.push(head.join(' '));
  if (!limitOk53_(ss)) {
    const fs = journalFormulas_();
    [JC.fromMine, JC.fromLimit, JC.limitWhy].forEach(c => {
      const rows = [];
      for (let r = J_FIRST; r <= J_LAST; r++) rows.push([rowF_(fs[c], r)]);
      setF_(sh.getRange(J_FIRST, colNum_(c), rows.length, 1), rows);
    });
    const m = ss.getSheetByName(MAIN_SHEET), i = m ? mainRowOf_(m, MAIN_NOREASON) : 0, row = mainRows_().find(x => x[0] === MAIN_NOREASON);
    if (i && row) setF_(m.getRange(i, 2), [[row[1]]]);
    out.push('«З ліміту»: повернення за покупку й зняття з банки спершу зменшують узяте з ліміту (раніше все йшло в «з моїх», навіть коли «мої» в мінусі). ' +
      '«З ліміту цього місяця», «' + MONTHS_SHEET + '», «Чому брав з ліміту» й звіти перерахуються самі.');
  }
  const back = saveRepair_(ss), loan = loanRepair_(ss);
  if (back.length) out.push('🫙 Зняття з банки: ' + back.map(x => dd_(x.key) + ' ' + money0_(x.abs) + ' («' + x.was + '» → «' + x.now + '»)').join('; ') +
    ': у «відкладено на погашення» було менше, ніж знято, тож воно ставало від\'ємним.');
  if (loan.cats) out.push('💳 «' + LOAN_NAME + '»: ' + loan.cats + ' надходжень тепер «' + CAT_LOAN_IN + '» (не ваші гроші, у «мої» не йдуть).' + (loan.loans.length ? ' ' +
    loanLines_({ loans: loan.loans }).join(' ').replace(/<\/?b>/g, '') : ''));
  dp.setProperty('own_v53', '1');
  try { SpreadsheetApp.flush(); reasonsSync_(ss); } catch (e) { /* причини поставить розклад */ }
  return out.length ? out : ['Переказів зі своїх карток поза таблицею, позик і зайвих знять немає; формули «з ліміту» на місці.'];
}

/* ---------- версія 54 (0.5.27: B-61…B-67) ---------- */

/**
 * «Кредит готівкою на N днів» у таблиці, де його операції розібрано до 0.5.27. Журнал: червоні надходження стають «Отримано в борг / кредит», червоні
 * списання відсотків: «Комісії й відсотки банку» (категорію, яку ви обрали самі, не чіпає). «Регулярні»: рядок, який імпорт зробив з «Погашення Кредит
 * готівкою…» як щомісячну розстрочку: якщо позика зараз відкрита (надходження без повного повернення), він стає її рядком (вид «кредит», «З» день позики,
 * сума, відсотки за ставкою минулої позики, ліміт «Mono: кредит готівкою»); якщо все повернуто: «Закрито» днем останнього погашення. Рядка немає, а
 * позика відкрита й не давніша за PARTS_OLD днів: новий рядок. → { ins, ints, opened: [{ name, abs, key, due, fee, was }], closed: [{ name, key }], lost: [назви] }
 */
function cashRepair_(ss) {
  const j = ss.getSheetByName(JOURNAL), reg = ss.getSheetByName(REG_SHEET), res = { ins: 0, ints: 0, opened: [], closed: [], lost: [] };
  if (!j || catTypes_(ss)[CAT_LOAN_IN] !== T_IN) return res;
  const auto = autoFact_(ss), today = todayKey_(ss), tz = ss.getSpreadsheetTimeZone(), rows = readJournal_(ss), prods = {};
  rows.forEach(r => {
    if (r.blank || !r.bank || !r.bank[0] || !r.key || isPlan_(r.e) || isDone_(r.e)) return;
    const ch = cashOf_(r.bank[1], Number(r.bank[2]));
    if (!ch) return;
    prods[cashKey_(ch.name)] = ch.name;
    if (!looseCat_(r.c) || (ch.kind !== 'in' && ch.kind !== 'interest')) return;
    const cat = ch.kind === 'in' ? CAT_LOAN_IN : CAT_FEE;
    j.getRange(r.row, colNum_(JC.cat)).setValue(cat);
    if (auto && r.e === STATUS_DRAFT && String(r.d).indexOf('⏳') < 0) j.getRange(r.row, colNum_(JC.status)).setValue(STATUS_FACT);
    r.c = cat;
    if (ch.kind === 'in') res.ins++; else res.ints++;
  });
  if (!reg || !regIsX_(reg) || !Object.keys(prods).length) return res;
  const n = REG_LAST - REG_FIRST + 1, v = reg.getRange(REG_FIRST, 1, n, REG_IN_N).getValues(), D = k => Utilities.parseDate(k, tz, 'yyyy-MM-dd'), fresh = [];
  const empty = x => x === '' || x === null || x === undefined;
  Object.keys(prods).forEach(k => {
    const name = prods[k], days = cashDays_(name);
    let bal = 0, open = '', sum = 0, zero = '';
    cashOps_(rows, name).forEach(z => {                                    // рахунок позики: взято мінус повернуто; нуль: позику закрито
      if (z.ch.kind === 'in') { if (bal <= 1) { open = z.o.key; sum = 0; bal = 0; } bal = round2_(bal + z.abs); sum = round2_(sum + z.abs); }
      else if (z.ch.kind !== 'interest') { bal = Math.max(0, round2_(bal - z.abs)); if (bal <= 1) { bal = 0; open = ''; zero = z.o.key; } }
    });
    const mine = v.map((r, i) => i).filter(i => String(v[i][0]).trim() && REG_DEBT_KINDS.indexOf(regKind_(v[i][10])) >= 0 &&
      (cashKey_(v[i][13]) === k || (!String(v[i][13]).trim() && cashKey_(v[i][0]) === k)));
    const live = mine.filter(i => empty(v[i][15])), good = i => regKind_(v[i][10]) === RK.credit && Number(v[i][11]) > 0;   // рядок уже як треба: ваш чи новий
    if (bal > 1 && open) {
      if (live.some(good)) return;
      const rate = cashRate_(rows, name), fee = rate ? round2_(sum * rate * days) : 0, due = addDays_(open, days), i = live[0];
      if (i !== undefined) {                                                // хибний щомісячний рядок стає рядком відкритої позики
        const was = Number(v[i][2]) || 0, row = REG_FIRST + i;
        reg.getRange(row, 3, 1, 4).setValues([[sum, Number(due.slice(8, 10)), REG_PER[0], D(open)]]);
        reg.getRange(row, 9).setValue(MOD_YES);
        reg.getRange(row, colNum_(RC.kind), 1, 5).setValues([[RK.credit, sum, fee > 0 ? fee : '', String(v[i][13]).trim() || name, String(v[i][14]).trim() || REG_LIM_CASH]]);
        res.opened.push({ name: String(v[i][0]).trim(), abs: sum, key: open, due: due, fee: fee, was: was });
        live.slice(1).forEach(q => { if (!good(q) && zero) { reg.getRange(REG_FIRST + q, colNum_(RC.closed)).setValue(D(zero)); res.closed.push({ name: String(v[q][0]).trim(), key: zero }); } });
      } else if (dayDiff_(today, open) <= PARTS_OLD) {
        const nm = partsName_(name.slice(0, 60), v.map(r => ({ name: String(r[0]).trim() })).concat(fresh));
        fresh.push({ row: null, name: nm, bank: name, dir: DEBT_OWE, monthly: sum, total: sum, left: sum, day: Number(due.slice(8, 10)), from: open, kind: RK.credit, cat: CAT_PARTS, closed: '',
          who: '', cash: days, fee: fee, lim: REG_LIM_CASH, due: due });
      }
      return;
    }
    live.forEach(i => {                                                     // позику повернуто: рядок без «Суми всього» (зроблений з погашення) закриваємо
      if (good(i) || !zero) return;
      reg.getRange(REG_FIRST + i, colNum_(RC.closed)).setValue(D(zero));
      res.closed.push({ name: String(v[i][0]).trim(), key: zero });
    });
  });
  if (fresh.length) {
    const r = regDebtRowsAdd_(ss, reg, fresh);
    fresh.forEach(d => { if (r.added.indexOf(d.name) >= 0) res.opened.push({ name: d.name, abs: d.total, key: d.from, due: d.due, fee: d.fee, was: 0 }); });
    res.lost = r.left.map(d => d.name);
    if (r.left.length) partsWaitSet_(partsWait_().concat(r.left.map(partsWaitOf_)));
  }
  return res;
}

/**
 * «Розстрочка на картку» в таблиці з 0.5.26: (B-65) відкритим рядкам знаходимо їхню операцію банку (сума позики = «Сума всього», «З» = день позики через
 * місяць) і запам'ятовуємо зв'язок; (B-62) рядкам ще без платежу ставимо платіж і суму з комісією за вашими минулими позиками (loanTerms_), з
 * приміткою «≈ звірте». Історії немає чи вона різна: лишаємо як є («Лишилось» однаково вже дорівнює позиці). «Суму всього» змінили ви: не чіпаємо.
 * → { linked, filled: [{ name, monthly, total, n }], terms }
 */
function loanFix_(ss) {
  const reg = ss.getSheetByName(REG_SHEET), res = { linked: 0, filled: [], terms: null };
  if (!reg || !regIsX_(reg) || !ss.getSheetByName(JOURNAL)) return res;
  const rows = readJournal_(ss), dp = PropertiesService.getDocumentProperties(), ids = jsonProp_(dp, LOAN_IDS_PROP) || {}, was = JSON.stringify(ids);
  const loans = regListAll_(ss).filter(r => r.name && r.kind === RK.inst && r.on && !r.closed && (LOAN_RE.test(r.bank) || LOAN_RE.test(r.name)));
  if (!loans.length) return res;
  const used = {}, sumOf = {};
  Object.keys(ids).forEach(k => { used[String(ids[k])] = 1; });
  const ins = rows.filter(o => !o.blank && o.bank && o.bank[0] && o.key && Number(o.bank[2]) > 0 && !isPlan_(o.e) && LOAN_RE.test(String(o.bank[1])));
  const fromOf = key => { const next = addDays_(lastDayOf_(key.slice(0, 7)), 1).slice(0, 7), day = Number(key.slice(8, 10)); return next + '-' + pad2_(Math.min(day, Number(lastDayOf_(next).slice(8)))); };
  loans.forEach(r => {
    if (ids[r.name]) { const o = ins.find(x => String(x.bank[0]) === String(ids[r.name])); if (o) sumOf[r.name] = Number(o.bank[2]); return; }
    const hit = ins.find(o => !used[String(o.bank[0])] && r.total > 0 && Math.abs(Number(o.bank[2]) - r.total) < 0.005 && r.from === fromOf(o.key));
    if (!hit) return;
    ids[r.name] = String(hit.bank[0]); used[String(hit.bank[0])] = 1; sumOf[r.name] = Number(hit.bank[2]); res.linked++;
  });
  if (JSON.stringify(ids) !== was) dp.setProperty(LOAN_IDS_PROP, JSON.stringify(ids));
  const terms = res.terms = loanTerms_(rows);
  if (!terms) return res;
  loans.filter(regLoanBlank_).forEach(r => {
    const abs = sumOf[r.name];
    if (!(abs > 0) || Math.abs(r.total - abs) > 0.005) return;              // позику не знайшли чи «Суму всього» ви вже вписали самі
    const total = round2_(abs * terms.ratio), monthly = terms.n ? round2_(total / terms.n) : 0, row = REG_FIRST + r.i;
    reg.getRange(row, colNum_(RC.total)).setValue(total);
    if (monthly > 0) reg.getRange(row, 3).setValue(monthly);
    reg.getRange(row, 1).setNote(loanEstNote_(terms));
    res.filled.push({ name: r.name, monthly: monthly, total: total, n: terms.n });
  });
  return res;
}

/**
 * (B-63) Запропоновані правила «✨ нове, підтвердіть» для людини, якій ви платите за кількома планами чи категоріями («Олена К. → Повернення боргу»):
 * підтвердили б таке правило, і всі перекази їй ішли б в одну категорію. Прибираємо; ваші активні правила не чіпаємо. → [тексти]
 */
function rulesSharedClean_(ss, rows) {
  const sh = ss.getSheetByName(RULES_SHEET), out = [];
  if (!sh) return out;
  const v = sh.getRange(RULES_FIRST, 1, RULES_LAST - RULES_FIRST + 1, 7).getValues();
  let idx = null;
  v.forEach((r, i) => {
    const text = String(r[1] || '').trim();
    if (String(r[0]).trim() !== NEW_RULE || !text || String(r[2] || 'опис банку').trim() !== 'опис банку' || text.indexOf(',') >= 0 || !payeeKey_(text)) return;
    if (partsOf_(text, PARTS_MCC) || cashOf_(text, -1) || ownText_(text) || saveOf_(text)) return;   // «Платіж МАГАЗИН», «Погашення …», свої картки й банки: не люди
    idx = idx || payeeIndex_(rows);
    if (!rows.some(o => o.bank && o.bank[0] && TRANSFER_MCC.indexOf(Number(o.bank[3])) >= 0 && payeeSame_(text, o.bank[1]))) return;   // лише отримувачі переказів
    const u = payeeUsesIdx_(idx, '', text, -1);
    if (Object.keys(u.names).length + Object.keys(u.cats).length < 2) return;
    sh.getRange(RULES_FIRST + i, 1, 1, 7).setValues([['', '', '', '', '', '', '']]);
    out.push(text + ' → ' + String(r[4] || ''));
  });
  return out;
}

/** Опис модулів на «Налаштуваннях» (колонка «Що робить») нинішнім текстом: ваші «так» / «ні» не чіпає. → скільки рядків змінено */
function modWhatFix_(ss) {
  const b = modBlock_(ss);
  if (!b || b.old) return 0;
  const cur = b.sh.getRange(b.first, 1, MODS.length, 3).getValues();
  let k = 0;
  MODS.forEach((m, i) => { if (String(cur[i][0]) === m.name && String(cur[i][2]) !== m.what) { b.sh.getRange(b.first + i, 3).setValue(m.what); k++; } });
  return k;
}

/** Версія 55: що вже нове (за формулами, без позначки: нова таблиця будується одразу такою). */
function today55Parts_(ss) {
  const j = ss.getSheetByName(JOURNAL), days = ss.getSheetByName(DAYS_SHEET), ch = ss.getSheetByName(CH_SHEET);
  const k = CH_KEYS.indexOf('planOut'), cover = '$' + DAYS_COVER.charAt(0) + '$' + DAYS_COVER.slice(1);
  return {
    journal: !j || (journalHas_(ss, JC.period, MAIN_PER.key) && journalHas_(ss, JC.cross, 'TODAY()') && journalHas_(ss, JC.forecast, '"' + K_LATE + ' з "') &&
      journalHas_(ss, JC.forecast, '"' + PLAN_PART.trim() + '"')),
    colors: !j || j.getConditionalFormatRules().some(r => { const b = r.getBooleanCondition && r.getBooleanCondition(); return !!b && String(b.getCriteriaValues()[0]) === '=LEFT($K5)="' + K_LATE + '"'; }),
    days: !days || (String(days.getRange('B3').getFormula()).indexOf(cover) > 0 && String(days.getRange(DAYS_FIRST, colNum_('K')).getFormula()).indexOf('"<="&$A') > 0),
    main: !ss.getSheetByName(MAIN_SHEET) || mainFormula_(ss, MAIN_MON.tot).indexOf(J_RANGE(JC.planMine) + ',' + J_RANGE(JC.date) + ',"<="&EOMONTH(') > 0,
    header: !j || !headerIsNew_(ss) || String(j.getRange('A2').getFormula()).indexOf("'" + BANK_SHEET + "'!$B$2") > 0,
    charts: !ch || chartsDataOld_(ss) || k < 0 || String(ch.getRange(k + 2, 2).getFormula()).indexOf('">="&') < 0,
  };
}
function todayOk55_(ss) { const p = today55Parts_(ss); return Object.keys(p).every(k => p[k]); }

/**
 * Версія 55 (0.5.28: B-38, B-39, B-40). Журнал: AJ (період прострочених планів: нинішній), AK, K (⏰ і ◔), кольори; «Дні» (плани з минулою датою в
 * сьогоднішньому дні, темп без оплат за планами); «Головне» й шапка журналу; «Дані графіків»; розклад імпорту; порядок журналу й плани одразу.
 * Ваші записи (дати, суми, категорії, статуси) не змінюються.
 */
function stepToday55_(ss) {
  const out = [], p = today55Parts_(ss), j = ss.getSheetByName(JOURNAL), tz = ss.getSpreadsheetTimeZone();
  if (!p.journal) {
    const sh = ensureSize_(j, J_LAST, colNum_(J_SERVICE_LAST)), fs = journalFormulas_();
    [JC.period, JC.cross, JC.forecast].forEach(c => {
      const rows = [];
      for (let r = J_FIRST; r <= J_LAST; r++) rows.push([rowF_(fs[c], r)]);
      setF_(sh.getRange(J_FIRST, colNum_(c), rows.length, 1), rows);
    });
    journalForecastLook_(sh);
  }
  if (!p.colors) journalColors_(j);
  if (!p.days) buildDays_(ss);
  if (!p.main || !p.header) buildMain_(ss);                                  // формули за підписами, шапка журналу теж
  if (!p.charts) {
    const ch = ss.getSheetByName(CH_SHEET), keys = chartsKeys_();
    ['mineMonth', 'planOut'].forEach(name => { const i = CH_KEYS.indexOf(name), key = keys.find(x => x[0] === name); if (i >= 0 && key) setF_(ch.getRange(i + 2, 2), [[chFill_(key[2])]]); });
  }
  const reg0 = ss.getSheetByName(REG_SHEET);
  if (reg0 && regIsX_(reg0)) { try { reg0.getRange(REG_HEAD, colNum_(RC.bank)).setNote(REG_BANK_NOTE); } catch (e) { /* примітка не критична */ } }
  let slots = false;
  try { slots = importSlotsFix_(tz); } catch (e) { /* розклад оновить наступний імпорт */ }
  try { sortCore_(ss); } catch (e) { /* порядок наведе розклад */ }
  const reg = ss.getSheetByName(REG_SHEET);
  if (reg && j) { try { regPlansSync_(ss); } catch (e) { /* плани оновить розклад */ } }
  out.push('⏰ План з минулою датою тепер рахується сьогоднішнім днем: у «моїх» нинішнього періоду, у прогнозі «Днів» і місяця, а не в періоді, що вже закрився. ' +
    'У журналі він стоїть угорі, одразу під рядками для вводу (дата в рядку та сама), у «Прогнозі»: «' + K_LATE + ' з дд.мм, рахується сьогодні». ' +
    'Сплатили: «' + STATUS_DONE + '»; ще ні: змініть дату на майбутню; не треба: видаліть рядок. Сам такий план не зникає.');
  try {
    const rows = readJournal_(ss), today = todayKey_(ss), late = rows.filter(o => !o.blank && isPlan_(o.e) && !isBudPlan_(o) && o.key && o.key < today);
    if (late.length) out.push('Зараз таких планів: ' + late.length + ' на ' + money0_(late.reduce((x, o) => x + (Number(o.b) || 0), 0)) + ': ' +
      late.slice(0, 6).map(o => planName_(o) + ' ' + money0_(o.b) + ' (з ' + dd_(o.key) + ')').join('; ') + (late.length > 6 ? '; …' : '') + '.');
    out.push('🧾 Кілька платежів однієї категорії (газ, світло, вода окремо) зменшують план цієї категорії: правило в ній має бути одне, а в його «Назві в банку» ' +
      'стояти «' + REG_ANY + '». Цю позначку таблиця ставить сама, коли бачить в один день платежі категорії різним отримувачам (можна вписати й самому; ' +
      'не треба: впишіть туди свого отримувача). Разом від 75 % плану місяць сплачено, менше: лишається план на залишок («' + PLAN_PART.trim() +
      ' сплачено … з …»). Ваш «' + STATUS_DONE + '» на залишку записує, скільки сплачено, для «' + PF_SHEET + '».');
    if (reg) {
      const part = regWanted_(regList_(ss), rows, today, lastDayOf_(addDays_(lastDayOf_(today.slice(0, 7)), 1).slice(0, 7)), catTypes_(ss)).part;
      const any = regList_(ss).filter(r => r.on && regAny_(r.bank)).map(r => '«' + r.name + '»');
      if (any.length) out.push('«' + REG_SHEET + '», «Назва в банку» = «' + REG_ANY + '»: ' + any.slice(0, 6).join(', ') + (any.length > 6 ? ' …' : '') + '.');
      if (part.length) out.push('Так зараз: ' + part.slice(0, 5).map(x => '«' + x.key.slice(REG_TAG.length) + '»: сплачено ' + money0_(x.got) + ' з ' + money0_(x.of) +
        ', план на залишок ' + money0_(round2_(x.of - x.got))).join('; ') + '. Якщо це вже все за місяць: «' + STATUS_DONE + '» (і зменште суму на «' + REG_SHEET + '»).');
    }
  } catch (e) { /* без переліку */ }
  out.push('🧭 «Якщо тратити як зараз»: темп тепер без оплат, які вже стоять планами «' + REG_SHEET + '» (комуналка, підписки, комісія за грейс): раніше вони рахувались двічі, ' +
    'темпом і планом. Скільки таких оплат за 30 днів: «' + DAYS_SHEET + '», ' + DAYS_COVER + '.');
  out.push('💳 Шапка журналу: «💳 У Mono гг:хх» показує ту саму цифру, що й застосунок банку (ваші гроші разом з кредитним лімітом), і час останнього імпорту ' +
    '(не сьогодні: дату). Поруч з грейсом тепер «Борг за лімітом»; комісія за грейс і далі стоїть планом «' + GRACE_RULE + '».');
  out.push('🏦 Імпорт з банку за розкладом тепер ще й зранку: ' + IMPORT_SLOTS + '.' + (slots ? ' Ваш розклад оновлено.' : ' Розклад увімкнено в когось іще: оновиться сам з його наступним імпортом.'));
  return out;
}

/**
 * Версія 56 (0.5.29: B-41, B-49, B-52, B-53, B-57, B-70, B-74). Формул не міняє. У журналі: категорія чернеток «Видача готівки …» і чернеток відомого
 * отримувача, застарілі підказки в коментарях; на «Правилах»: запропоновані правила без отримувача; на «Регулярних»: давно закриті борги в архів, якщо
 * мало місця. Ваші суми, факти й категорії, які ви обрали самі, не змінюються.
 */
function stepHints56_(ss) {
  const out = [], dp = PropertiesService.getDocumentProperties(), j = ss.getSheetByName(JOURNAL), reg = ss.getSheetByName(REG_SHEET);
  const list = (a, k) => a.slice(0, k).join('; ') + (a.length > k ? '; … ще ' + (a.length - k) : '');
  let rules = [], cash = [], hints = { plan: 0, usual: 0 }, arch = [], recat = 0;
  try { rules = rulesVagueClean_(ss); } catch (e) { rules = []; }
  try { cash = cashDraftsFix_(ss); } catch (e) { cash = []; }
  try { recat = draftsRecat_(ss); } catch (e) { recat = 0; }
  try { hints = importHintsRecheck_(ss); } catch (e) { hints = { plan: 0, usual: 0 }; }
  try { arch = regArchive_(ss, todayKey_(ss)); } catch (e) { arch = []; }
  if (reg && j) { try { regPlansSync_(ss); } catch (e) { /* плани й підказки на планах оновить розклад */ } }
  dp.setProperty('hints_v56', '1');
  out.push('💡 Підказки «схоже на план», «схоже, вже сплачено» й «зазвичай» лишились там, де мають зміст: сума в межах ±10 % (було ±25 %), план не чужого отримувача й не той, ' +
    'який досі платили іншій людині; переказ на свою картку підказує лише плани накопичень; «зазвичай» не пишемо для описів без отримувача («Переказ на картку»).' +
    (hints.plan || hints.usual ? ' З коментарів у журналі прибрано: «схоже на план» ' + hints.plan + ', «зазвичай» ' + hints.usual + '.' : ''));
  if (rules.length) out.push('✨ «' + RULES_SHEET + '»: прибрано запропоновані правила, які звели б різних людей в одну категорію: ' + list(rules, 5) + '. Таких більше не пропоную.');
  out.push('🏧 «Видача готівки <магазин>» (готівка на касі) тепер «' + CAT_CASH + '», а не категорія магазину.' + (cash.length ? ' Виправлено чернеток: ' + list(cash, 4) + '.' : ''));
  try {
    const today = todayKey_(ss), held = readJournal_(ss).filter(o => !o.blank && o.bank && o.bank[0] && !isPlan_(o.e) && !isDone_(o.e) && String(o.d).indexOf('⏳ в обробці') >= 0).map(o => o.key).sort();
    const old = held.filter(k => dayDiff_(today, k) > HOLD_MAX_DAYS).length;
    out.push('⏳ «В обробці»: позначка зникає, щойно банк провів операцію, і в рядка без категорії теж; імпорт питає банк від найстарішої такої операції (до ' + HOLD_MAX_DAYS +
      ' дня), а не лише за три останні дні; чернетку, яку банк скасував, прибирає.' + (held.length ? ' Зараз таких рядків: ' + held.length + ', найстаріший від ' + dd_(held[0]) + ': наступний імпорт їх перевірить' +
      (old ? ' (старших за ' + HOLD_MAX_DAYS + ' день: ' + old + ', з них позначку просто зніме)' : '') + '.' : ''));
  } catch (e) { /* без переліку */ }
  out.push('🏷 Операція отримувача, записаного в «Назві в банку» правила на «' + REG_SHEET + '», бере категорію цього правила й тоді, коли план місяця вже закрито.' +
    (recat ? ' Чернеток, що отримали категорію: ' + recat + '.' : ''));
  out.push('📅 План «щокварталу» чи «щороку» більше не закриває щомісячний платіж іншого магазину тієї ж категорії. Та сама сума, що й план, але в іншій категорії: ' +
    'на плані підказка «схоже, вже сплачено».');
  if (arch.length) out.push('🗄 На «' + REG_SHEET + '» бракувало місця: борги, закриті понад ' + REG_ARCH_DAYS + ' днів тому, переїхали на аркуш «' + REG_ARCH_SHEET + '»: ' + list(arch, 8) +
    '. Їхні платежі в журналі на місці.');
  try { const need = fopNeedGroup_(ss, readJournal_(ss)); if (need) out.push('🧾 ' + need.text); } catch (e) { /* без нагадування */ }
  return out;
}

/** Версія 54 (0.5.27: B-61…B-67). Ваші суми, категорії, які ви обрали самі, і рядки «Регулярних» з вашими числами не змінюються. */
function stepCompat54_(ss) {
  const out = [], dp = PropertiesService.getDocumentProperties(), reg = ss.getSheetByName(REG_SHEET);
  const list = (a, k) => a.slice(0, k).join(', ') + (a.length > k ? ' і ще ' + (a.length - k) : '');
  const added = rulesUpgrade54_(ss);
  let recat = 0;
  try { recat = draftsRecat_(ss); } catch (e) { recat = 0; }
  if (added.length || recat) out.push('«Правила»: «Google», «Apple» і MCC 5818 тепер «Підписки» (слова запасні: правило з MCC іде раніше)' +
    (recat ? '; операцій без категорії, що отримали її за правилами: ' + recat : '') + '.');
  const cash = cashRepair_(ss);
  if (cash.ins || cash.ints) out.push('💵 «Кредит готівкою»: надходжень, які тепер «' + CAT_LOAN_IN + '» (не ваші гроші, у «мої» не йдуть): ' + cash.ins +
    '; списань відсотків, які тепер «' + CAT_FEE + '»: ' + cash.ints + '.');
  cash.opened.forEach(x => out.push('💵 «' + x.name + '»: відкрита позика ' + money0_(x.abs) + ' від ' + dd_(x.key) + (x.was ? ' (рядок був щомісячним боргом ' + money_(x.was) +
    ' з погашення минулої позики)' : '') + '. Тепер один план на ' + dd_(x.due) + ': ' + money_(round2_(x.abs + x.fee)) + (x.fee > 0 ? ' (тіло й відсотки за ставкою минулої позики)' :
    ' (лише тіло; відсотки впише перше списання банку)') + '; не погасите: строк сам перейде далі. Ліміт: «' + REG_LIM_CASH + '».'));
  if (cash.closed.length) out.push('💵 Позику повернуто, рядок закрито: ' + cash.closed.map(x => '«' + x.name + '» (' + dd_(x.key) + ')').join(', ') + '. Його плани зникнуть.');
  if (cash.lost.length) out.push('⚠️ ' + partsLostText_(cash.lost).replace(/<\/?b>/g, ''));
  const loan = loanFix_(ss);
  if (loan.filled.length) out.push('💳 «' + LOAN_NAME + '»: платіж і сума з комісією за вашими минулими позиками (' + (loan.terms.n ? loan.terms.n + ' ' + regPays_(loan.terms.n) + ', ' : '') + 'разом ' +
    String(Math.round(loan.terms.ratio * 1000) / 10).replace('.', ',') + ' % суми): ' + loan.filled.map(x => x.name + ': ' + (x.monthly > 0 ? money_(x.monthly) + (x.n ? ' × ' + x.n : '') + ', ' : '') +
    'разом ' + money_(x.total)).join('; ') + '. ≈ Звірте з Mono → «Кредити»: не так, виправте C чи L.');
  let rows = null;
  try {
    rows = readJournal_(ss);
    const gone = rulesSharedClean_(ss, rows);
    if (gone.length) out.push('«Правила»: прибрано запропоновані правила для людей, яким ви платите за кількома планами (підтвердили б, і всі перекази їм ішли б в одну категорію): ' + list(gone, 6) + '.');
    if (reg && regIsX_(reg)) {                                              // «Назва в банку» = людина, якій платите й за інше
      const idx = payeeIndex_(rows), rules = regList_(ss).filter(r => r.on && !r.budget), regsN = {}, types = catTypes_(ss);
      rules.forEach(r => { if (!regsN[r.name]) regsN[r.name] = { bank: r.bank }; });
      const sh = rules.filter(r => !r.debt && r.bank && payeeShared_(payeeUsesIdx_(idx, '', r.bank, types[r.cat] === T_IN ? 1 : -1), regsN, r.name, r.cat, r.bank)).map(r => '«' + r.name + '» (' + r.bank + ')');
      if (sh.length) out.push('«' + REG_SHEET + '», «Назва в банку»: ' + list(sh, 6) + ': цьому отримувачу ви платите й за інше, тож план тепер підбирається за сумою ±10 % чи назвою плану в коментарі, а не за будь-якої суми.');
    }
  } catch (e) { /* не критично */ }
  if (modWhatFix_(ss)) out.push('«' + SETTINGS_SHEET + '»: опис модулів оновлено. Тривоги «впишіть платіж позики» і «немає вільного рядка» тепер приходять і з вимкненим модулем «' + modName_('debts') + '».');
  dp.setProperty('compat_v54', '1');
  if (reg && ss.getSheetByName(JOURNAL)) { try { regPlansSync_(ss); } catch (e) { /* плани оновить розклад */ } }
  out.push('Далі: людині, якій платите за кількома планами, план підбирається за сумою й коментарем; покупка карткою не закриває борг; один переказ на два плани лише поруч з їхніми датами.');
  return out;
}

/** Версія 52 (0.5.25: B-35, B-47): вставлені рядки «Регулярних», покупки частинами без рядка боргу, плани. Ваші категорії, суми й рядки не змінюються. */
function stepParts52_(ss) {
  const out = [], sh = ss.getSheetByName(REG_SHEET), dp = PropertiesService.getDocumentProperties();
  dp.deleteProperty(REG_FIX_PROP);
  const fix = regRowsFix_(ss, sh), r = partsRepair_(ss);
  const list = (a, k) => a.slice(0, k).join(', ') + (a.length > k ? ' і ще ' + (a.length - k) : '');
  if (r.added.length) out.push('Покупки частинами, яких не було в боргах і прогнозі: додано рядків ' + r.added.length + ' (' +
    list(r.added.map(x => x.name + ' ' + money0_(x.monthly) + ', ' + x.day + '-го'), 14) + '), разом ' + money0_(r.added.reduce((s, x) => s + x.monthly, 0)) +
    ' на місяць. Впишіть їм «Суму всього» (' + RC.total + ') з застосунку банку: без неї є лише найближчі плани.');
  if (r.left.length) out.push('⚠️ ' + partsLostText_(r.left).replace(/<\/?b>/g, ''));
  if (r.cats) out.push('Операції «Платіж МАГАЗИН» у журналі отримали категорію «' + CAT_PARTS + '»: ' + r.cats + (r.off ? ', з них скасованих (Mono повернув платіж, рядка для них не треба): ' + r.off : '') + '.');
  if (r.days.length) out.push('День платежу й «З» за першим платежем, а не за достроковим погашенням: ' + list(r.days, 10) + '.');
  if (r.renamed.length) out.push('Назви без «monomarket»: ' + list(r.renamed, 6) + ' (і в журналі).');
  if (r.swapped.length) out.push('Місце на «' + REG_SHEET + '» звільнили приклади з «ні», яких ви не вмикали: ' + list(r.swapped, 12) + '.');
  if (fix && fix.formulas) out.push('«' + REG_SHEET + '»: службові формули знову в усіх рядках (вставлений рядок їх не мав, тож не йшов у «Борги / міс» і «Лишається»).');
  if (fix && fix.blocks) out.push('«' + REG_SHEET + '»: ліміти й «💰 Накопичення» знову на своїх місцях (вони з\'їхали через вставлений чи видалений рядок).');
  if (fix && fix.moved.length) out.push('«' + REG_SHEET + '»: рядки, що опинились нижче ' + REG_LAST + '-го й не рахувались, перенесено в таблицю: ' + list(fix.moved, 8) + '.');
  if (fix && fix.left.length) out.push('⚠️ «' + REG_SHEET + '»: нижче ' + REG_LAST + '-го рядка й поки не рахуються (немає місця): ' + list(fix.left, 8) + '.');
  dp.setProperty('parts_v52', '1');
  if (sh && ss.getSheetByName(JOURNAL)) { try { regPlansSync_(ss); } catch (e) { /* плани оновить розклад */ } }
  return out.length ? out : ['Покупок частинами без рядка боргу немає, «' + REG_SHEET + '» на місці.'];
}

/** Теги журналу «[Регулярний] Старе…», «[Борг] Старе…» → нова назва (map: { старе: нове }). Інші назви з тим самим початком не чіпає. → скільки рядків */
function regRenameTags_(j, map, seen) {
  const d = j.getRange(J_FIRST, colNum_(JC.note), J_LAST - J_FIRST + 1, 1).getValues();
  let k = 0;
  d.forEach((x, i) => {
    const s = String(x[0] || '');
    Object.keys(map).forEach(old => {
      [REG_TAG, DEBT_TAG].forEach(tag => {
        const a = tag + old;
        if (s.indexOf(a) === 0 && (s.length === a.length || s.charAt(a.length) === ':' || s.slice(a.length, a.length + 3) === ' · ')) {
          const now = tag + map[old] + s.slice(a.length);
          j.getRange(J_FIRST + i, colNum_(JC.note)).setValue(now); k++;
          if (seen) seen.push([s, now]);
        }
      });
    });
  });
  return k;
}

/** Рядки боргів «наступного платежу X» → «X» (назва, «Назва в банку», теги журналу). Така назва вже є: рядок не чіпаємо. → [«старе → нове»] */
function partsRename38_(ss) {
  const reg = ss.getSheetByName(REG_SHEET), j = ss.getSheetByName(JOURNAL), out = [];
  const n = REG_LAST - REG_FIRST + 1, v = reg.getRange(REG_FIRST, 1, n, REG_IN_N).getValues(), names = v.map(r => String(r[0]).trim()), map = {};
  v.forEach((r, i) => {
    const old = names[i];
    if (!old || REG_DEBT_KINDS.indexOf(regKind_(r[10])) < 0 || !PARTS_NEXT_RE.test(old)) return;
    const nw = old.replace(PARTS_NEXT_RE, '').trim();
    if (!nw || names.indexOf(nw) >= 0) return;
    reg.getRange(REG_FIRST + i, 1).setValue(nw);
    if (PARTS_NEXT_RE.test(String(r[13]).trim())) reg.getRange(REG_FIRST + i, colNum_(RC.bank)).setValue(String(r[13]).trim().replace(PARTS_NEXT_RE, '').trim());
    names[i] = nw; map[old] = nw; out.push('«' + old + '» → «' + nw + '»');
  });
  if (out.length && j) regRenameTags_(j, map);
  return out;
}

/** Версія 16: формула «Списання» (T) рахує мінус у витратах як повернення; підказка про суму. Ваші рядки й інші колонки не змінюються. */
function stepRefund16_(ss) {
  const sh = ss.getSheetByName(JOURNAL);
  if (!sh) return ['Журналу немає: нічого оновлювати.'];
  const f = journalFormulas_().T, rows = [];
  for (let r = J_FIRST; r <= J_LAST; r++) rows.push([rowF_(f, r)]);
  setF_(sh.getRange(J_FIRST, colNum_(JC.out), rows.length, 1), rows);
  if (headerIsNew_(ss)) sh.getRange('A3').setNote(headerNote_());
  else if (/завжди додатна/.test(String(sh.getRange(2, 1).getValue()))) sh.getRange(2, 1).setValue(String(sh.getRange(2, 1).getValue()).replace('сума (завжди додатна)', J_SUM_HINT));
  try { startRefresh_(ss); } catch (e) { /* «Швидке підключення» оновиться завтра */ }
  return ['Повернення за покупку: пишіть суму з мінусом у категорії покупки (наприклад, «Одяг −1 200»). Витрати категорії зменшаться, гроші повернуться в «мої».',
    'Імпорт з банку робить це сам для «Скасування. …» від Mono: бере категорію покупки з журналу.'];
}

/** Колонка журналу з формулою як у цьому коді (перший і останній рядок). */
function journalColOk_(ss, c) {
  const sh = ss.getSheetByName(JOURNAL), f = journalFormulas_()[c], col = colNum_(c);
  return sh.getRange(J_FIRST, col).getFormula() === rowF_(f, J_FIRST) && sh.getRange(J_LAST, col).getFormula() === rowF_(f, J_LAST);
}

/** Версія 24: формула AH (сума зі знаком) з чернетками з банку; «Перевірка» без окремого додавання чернеток; кольори «Регулярних». Ваші рядки не змінюються. */
function stepCard24_(ss) {
  const sh = ss.getSheetByName(JOURNAL), f = journalFormulas_().AH, rows = [];
  for (let r = J_FIRST; r <= J_LAST; r++) rows.push([rowF_(f, r)]);
  setF_(sh.getRange(J_FIRST, colNum_(JC.signedAll), rows.length, 1), rows);
  if (ss.getSheetByName(CHECK_SHEET)) buildCheck_(ss);
  if (ss.getSheetByName(REG_SHEET)) regColors_(ss, true);
  return ['«На картці» тепер з чернетками з банку: операція без категорії вже змінила залишок картки. Статистика категорій чекає категорію (у «моїх» чернетки з версії 33 теж одразу).',
    '«' + REG_SHEET + '»: кольори рядків поставлено знову (увімкнені: колір групи, вимкнені сірі).'];
}

/** Версія 29: колонки K (прогноз) і AI (зміна «моїх» планом), J з прогнозом для планів, кольори. Ваші записи не змінюються. */
function stepForecast29_(ss) {
  const sh = ensureSize_(ss.getSheetByName(JOURNAL), J_LAST, colNum_(J_SERVICE_LAST)), fs = journalFormulas_();
  ['J', JC.forecast, JC.planMine].forEach(c => {
    const rows = [];
    for (let r = J_FIRST; r <= J_LAST; r++) rows.push([rowF_(fs[c], r)]);
    setF_(sh.getRange(J_FIRST, colNum_(c), rows.length, 1), rows);
  });
  sh.getRange(J_HEAD, colNum_(JC.planMine)).setValue(J_HEADERS.AI).setFontWeight('bold').setWrap(true);
  sh.hideColumns(colNum_(JC.planMine));
  journalForecastLook_(sh);
  journalColors_(sh);
  return ['«Мої після операції» тепер і для планів: скільки «моїх» лишиться після кожного майбутнього платежу.',
    'Нова колонка «Прогноз (для планів)»: ⛔ касовий розрив (картки з лімітом не вистачить), ⚠ близько до ліміту, ▲ платіж уже з ліміту. Такі плани підсвічено.',
    'Telegram зранку підкаже, що перенести на після найближчого надходження, щоб не піти в розрив.'];
}

/** Версія 28: формули Q (бюджетний місяць) і J («Мої після операції»), кольори журналу, «Дні», підпис «Налаштувань» B5. Ваші записи не змінюються. */
function stepBudgetMonth28_(ss) {
  const sh = ss.getSheetByName(JOURNAL), fs = journalFormulas_();
  [JC.bmonth, 'J'].forEach(c => {
    const rows = [];
    for (let r = J_FIRST; r <= J_LAST; r++) rows.push([rowF_(fs[c], r)]);
    setF_(sh.getRange(J_FIRST, colNum_(c), rows.length, 1), rows);
  });
  journalColors_(sh);
  if (ss.getSheetByName(DAYS_SHEET)) buildDays_(ss);
  const set = ss.getSheetByName(SETTINGS_SHEET);
  if (set && /^Дохід з цього числа йде в бюджет наступного місяця/.test(String(set.getRange('A5').getValue()))) set.getRange('A5').setValue(SET_BDAY_LABEL);
  return ['Витрати після зарплати, що йде в наступний місяць (з дня «Налаштувань» B5), тепер рахуються в «мої» того ж місяця: заплатили з неї 30-го, і «вільно» це бачить.',
    '«Мої після операції» видно в кожному рядку; давніші за «Старт обліку» мають «' + J_BEFORE + '».'];
}

/** Версія 27: підпис «Налаштувань» A10 і ставка за видом основної картки Mono (якщо ви її не міняли). */
function stepRate27_(ss) {
  const set = ss.getSheetByName(SETTINGS_SHEET), a = String(set.getRange('A10').getValue());
  PropertiesService.getDocumentProperties().setProperty('rate_v27', '1');
  if (!a || /^Комісія за переказ з кредитного ліміту/.test(a)) set.getRange('A10').setValue(SET_RATE_LABEL);
  const r = rateAuto_(ss);
  return [r ? 'Комісія за переказ з ліміту за видом вашої картки Mono: ' + String(Math.round(r * 1000) / 10).replace('.', ',') + ' % («Налаштування», B10).'
    : 'Комісія за переказ з ліміту: ставка за видом картки Mono ставиться сама (Platinum 3,5 %, інші 4 %), поки ви її не змінили вручну.'];
}

/** Версія 26: формули журналу, де їх немає; кольори журналу (з ліміту); «Перевірка» з рядком «без формул». Ваші дані не змінюються. */
function stepJournalFix26_(ss) {
  const sh = ss.getSheetByName(JOURNAL), cols = journalFormulasFix_(ss);
  journalColors_(sh);
  if (ss.getSheetByName(CHECK_SHEET)) buildCheck_(ss);
  PropertiesService.getDocumentProperties().setProperty('jfix_v26', '1');
  return [cols.length ? 'Формули журналу поставлено знову в колонках ' + cols.join(', ') + ': їх стерли разом з рядками, тож частина операцій не рахувалась у «мої», «з ліміту» й «На картці».'
    : 'Формули журналу на місці.', 'Рядки «з ліміту» тепер помітні: сума й категорія помаранчеві, «Причина» яскраво, поки її не вписали.'];
}

/** Версія 25: стиль «Регулярних» прямо в клітинках (старі правила умовного форматування прибираються). Значення рядків не змінюються. */
function stepRegStyle25_(ss) {
  regColors_(ss, true);
  PropertiesService.getDocumentProperties().setProperty('reg_style_v25', '1');
  return ['«' + REG_SHEET + '»: новий стиль. Увімкнені («так») яскраві, кольором групи категорії, назва й сума жирні; вимкнені й приклади («ні») блідо-сірі курсивом.',
    'Перемкнули «так»/«ні» чи змінили категорію: колір міняється одразу.'];
}

/** Версія 23: правила податків за кодом бюджету у вільні рядки «Правил», потім старі червоні перекази й чернетки без категорії. */
function stepTax23_(ss) {
  const out = rulesUpgrade23_(ss).map(c => 'правило «' + c + '»');
  const n = ss.getSheetByName(JOURNAL) ? draftsRecat_(ss) : 0;
  if (n) out.push('чернеток отримали категорію: ' + n);
  PropertiesService.getDocumentProperties().setProperty('tax_v23', '1');
  return ['Оновлено: ' + (out.join('; ') || 'нічого') + '.'];
}

/** Версія 22: схована копія журналу і розклад onChange (видалені рядки назад). Дані журналу не змінюються. */
function stepProtect22_(ss) {
  const out = [];
  if (!ss.getSheetByName(SHADOW_SHEET)) { buildShadow_(ss); out.push('копія журналу «' + SHADOW_SHEET + '» (схована)'); } else shadowSave_(ss);
  if (!hasTrigger_(TRG.change)) { ensureChangeTrigger_(ss); out.push('розклад «видалені рядки назад»'); }
  if (PropertiesService.getDocumentProperties().getProperty('prot') === 'on') applyProtection_(ss);
  sheetShow_(ss, SHADOW_SHEET, false);
  return ['Оновлено: ' + (out.join('; ') || 'нічого') + '. Стерте записане в журналі повертається само; прибрати рядки: меню «' + WIPE_T + '…».'];
}

/** Версія 21: категорії й правила для маркетплейсів, потім правила для старих чернеток без категорії. */
function stepShops21_(ss) {
  const out = dictAddCats_(ss, [[CAT_PROM, T_SPEND, '🛍 Покупки'], [CAT_MONO, T_SPEND, '🛍 Покупки'], [CAT_NP, T_SPEND, '🛍 Покупки'], [CAT_CASH, T_SPEND, '📦 Інше']]);
  rulesUpgrade21_(ss).forEach(c => out.push('правило «' + c + '»'));
  const n = ss.getSheetByName(JOURNAL) ? draftsRecat_(ss) : 0;
  if (n) out.push('чернеток отримали категорію: ' + n);
  PropertiesService.getDocumentProperties().setProperty('shops_v21', '1');
  return ['Оновлено: ' + (out.join('; ') || 'нічого') + '.'];
}

/** Версія 20: порядок рядків «Регулярних» і кольори. Значення рядків не змінюються, лише місце. */
function stepRegOrder20_(ss) {
  const moved = regOrder_(ss);
  regColors_(ss, true);
  if (ss.getSheetByName(JOURNAL)) regPlansSync_(ss);
  return ['«' + REG_SHEET + '»: ' + (moved ? 'рядки впорядковано (угорі «Заплати собі» й «Інвестиції», далі ваші, приклади внизу)' : 'порядок уже такий') + '; кольори груп, вимкнені сірі.'];
}

/** «Вільно» з «моїх» і «Мін.» від сьогодні вже є? */
function freeNew_(ss) {
  const days = ss.getSheetByName(DAYS_SHEET), d = ss.getSheetByName(DICT_SHEET);
  return (!ss.getSheetByName(MAIN_SHEET) || mainHasLabel_(ss, MAIN_NEXT_FREE)) && (!days || String(days.getRange('B2').getFormula()).indexOf('=MINIFS(') === 0) &&
    (!d || String(d.getRange('V' + D_FIRST).getFormula()) !== '');
}

/** Версія 19: «Головне» (рядки наступного місяця), «Довідник» V, «Дні» B2:C4, шапка журналу. Ваші дані не змінюються. */
function stepFree19_(ss) {
  dictNextHelper_(ss);
  const main = ss.getSheetByName(MAIN_SHEET);
  if (main) {                                                      // рядки зсунулись: сховані за модулями ховаємо знову за підписами
    buildMain_(ss);
    try { main.showRows(1, Math.min(main.getMaxRows(), 120)); } catch (e) { /* ignore */ }
    mainRowsShow_(ss, MAIN_CREDIT, modOn_('credit')); mainRowsShow_(ss, MAIN_DEBTS, modOn_('debts'));
  }
  const days = ss.getSheetByName(DAYS_SHEET);
  if (days) daysTop_(days);
  if (headerIsNew_(ss)) journalHeader_(ss);
  return ['«Вільно» в шапці журналу тепер з «моїх» наступного місяця: дохід, що йде в місяць, мінус «на погашення ліміту», плани й бюджети категорій.',
    '«Мін.» і «як зараз»: на картці, лише від сьогодні.'];
}

/** Версія 18: категорії «Заплати собі» й «Інвестиції», два нові приклади на «Регулярних», шапка-плитки. Ваші рядки не змінюються. */
function stepReg18_(ss) {
  const out = dictSelfInvest_(ss);
  const n = regExamplesMore_(ss);
  if (n) out.push('прикладів на «' + REG_SHEET + '»: ' + n + ' (з «ні»)');
  if (regHeader_(ss)) out.push('шапка «' + REG_SHEET + '»: плитки в стилі «Charts»');
  return ['Оновлено: ' + (out.join('; ') || 'нічого') + '.', 'Рядки 1–3 «' + REG_SHEET + '» тепер шапка; пояснення в примітці на заголовку «Назва».'];
}

/** «Борги» вже з колонками L…O і блоком лімітів? (до версії 30) */
function debtsNew_(ss) {
  const sh = ss.getSheetByName(DEBTS_SHEET);
  return !!sh && sh.getMaxColumns() >= DEBT_OLD.cols && String(sh.getRange(DEBT_OLD.head, 12).getValue()) === DEBT_OLD.kindHead &&
    String(sh.getRange(DEBT_OLD.limHead, 1).getValue()) === DEBT_OLD.limTitle;
}

/** Версія 17 (до версії 30 тут додавались колонки «Боргам»): тепер крок 30 переносить «Борги» на «Регулярні» з усіма колонками. */
function stepParts17_(ss) {
  return ss.getSheetByName(DEBTS_SHEET) ? ['«' + DEBTS_SHEET + '» перейдуть на «' + REG_SHEET + '» (крок 30): вид, назва в банку, «Закрито», ліміти Mono.'] : ['Нічого.'];
}

/** Версія 31: формула Q (бюджетний місяць), «Дні», підпис «Налаштувань» A5, день зарплати з «Регулярних» у B5 (і D5). Ваші записи не змінюються. */
function stepSalary31_(ss) {
  const sh = ss.getSheetByName(JOURNAL), f = journalFormulas_()[JC.bmonth], rows = [];
  for (let r = J_FIRST; r <= J_LAST; r++) rows.push([rowF_(f, r)]);
  setF_(sh.getRange(J_FIRST, colNum_(JC.bmonth), rows.length, 1), rows);
  if (ss.getSheetByName(DAYS_SHEET)) buildDays_(ss);
  const set = ss.getSheetByName(SETTINGS_SHEET);
  if (set && /^(Бюджетний місяць|Дохід з цього числа)/.test(String(set.getRange('A5').getValue()))) set.getRange('A5').setValue(SET_BDAY_LABEL);
  let s = null;
  if (ss.getSheetByName(REG_SHEET)) { regBdaySync_(ss); s = regSalary_(ss); }
  return ['Бюджетний місяць тепер від зарплати до зарплати: ' + (s ? 'день зарплати (' + s.day + '-го, «' + s.name + '») узято з «' + REG_SHEET + '», далі він стежитиме сам' :
    'зарплати на «' + REG_SHEET + '» ще немає, тож лишився день з «Налаштувань» B5; додайте зарплату на «' + REG_SHEET + '» з «так», і день стане сам') + '.',
    'Зарплата прийшла до ' + REG_EARLY + ' днів раніше (скажімо, у п\'ятницю перед вихідними): новий бюджетний місяць починається з неї, разом з витратами після неї.'];
}

/** Версія 30: усе в «Регулярних» (37_Debts.gs, regUnify30_); захист з попередженням: нові колонки для вводу. */
function stepUnify30_(ss) {
  const out = regUnify30_(ss);
  try { if (modOn_('backup') && protectionOn_(ss)) applyProtection_(ss); } catch (e) { /* захист не критичний */ }
  try { sheetsVisibility_(ss); } catch (e) { /* видимість наведе наступне оновлення */ }
  return out;
}

/** Рядок цього модуля вже є в блоці (для кроків: новий модуль не має повторювати старі кроки). */
function modHas_(ss, id) {
  const b = modBlock_(ss), m = MODS.find(x => x.id === id);
  return !!b && b.sh.getRange(b.first, 1, MODS.length, 1).getValues().some(r => m ? modIs_(m, r[0]) : String(r[0]) === id);
}
/** Блок модулів має рядок для кожного модуля (нові модулі дописуються в кінець). */
function modBlockFull_(ss) {
  const b = modBlock_(ss);
  if (!b) return false;
  const v = b.sh.getRange(b.first, 1, MODS.length, 1).getValues();
  return MODS.every((m, i) => String(v[i][0]) === m.name);
}

/** Дописати порожні рядки нових модулів, не чіпаючи вже вибраних «так» / «ні». Інша назва в рядку: блок заново. */
function modBlockAdd_(ss) {
  const b = modBlock_(ss);
  if (!b) { modBlockBuild_(ss); return; }
  const st = ensureSize_(b.sh, b.first + MODS.length + 5, 4), F = b.first;
  const v = st.getRange(F, 1, MODS.length, 1).getValues(), init = modInitial_(ss);
  if (MODS.some((m, i) => String(v[i][0]) !== '' && String(v[i][0]) !== m.name)) { modBlockBuild_(ss, modRead_(ss)); return; }
  MODS.forEach((m, i) => {
    if (String(v[i][0]) !== '') return;
    st.getRange(F + i, 1, 1, 3).setValues([[m.name, init[m.id] ? MOD_YES : MOD_NO, m.what]]);
    st.getRange(F + i, 2).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList([MOD_YES, MOD_NO]).setAllowInvalid(false).build())
      .setHorizontalAlignment('center').setFontWeight('bold');
    st.getRange(F + i, 3).setFontColor('#5f6368');
  });
}

/** Наші вкладки в порядку SHEET_ORDER; чужі лишаються після них. Нічого не видаляє. */
function sheetsReorder_(ss) {
  if (!ss.setActiveSheet || !ss.moveActiveSheet) return;
  const was = ss.getActiveSheet ? ss.getActiveSheet() : null;
  SHEET_ORDER.filter(n => !!ss.getSheetByName(n)).forEach((n, i) => { ss.setActiveSheet(ss.getSheetByName(n)); ss.moveActiveSheet(i + 1); });
  try { if (was) ss.setActiveSheet(was); } catch (e) { /* ignore */ }
}

/** Вкладку name на місце pos (з 1); решти порядку не чіпає. */
function sheetAt_(ss, name, pos) {
  if (!ss.setActiveSheet || !ss.moveActiveSheet) return;
  const was = ss.getActiveSheet ? ss.getActiveSheet() : null;
  ss.setActiveSheet(ss.getSheetByName(name)); ss.moveActiveSheet(pos);
  try { if (was) ss.setActiveSheet(was); } catch (e) { /* ignore */ }
}

/** Видимість вкладок (і після перестановки: активація могла показати схований аркуш): VISIBLE_SHEETS завжди; решта за модулем «🗂 Усі аркуші» (all: його нове значення); «ФОП» і «Борги» ще й за своїми модулями. */
function sheetsVisibility_(ss, all) {
  const on = all === undefined ? modOn_('service') : all;
  VISIBLE_SHEETS.forEach(n => sheetShow_(ss, n, true));
  SERVICE_SHEETS.forEach(n => sheetShow_(ss, n, on));
  sheetShow_(ss, REG_SHEET, regShown_(ss, on));                         // версія 66: двигун «💳 Платежів»; на виду, лише коли просили
  if (ss.getSheetByName(PAY_SHEET)) sheetShow_(ss, PAY_SHEET_OLD, false);
  if (!modOn_('goal')) sheetShow_(ss, GOAL_SHEET, false);
  if (!modOn_('work')) sheetShow_(ss, WORK_SHEET, false);
  sheetShow_(ss, FOP_SHEET, on && modOn_('fop'));
  sheetShow_(ss, DEBTS_SHEET, true);                                    // старий аркуш лишився (не вмістився на «Регулярних»): на виду, щоб помітити
  sheetShow_(ss, DEBTS_ARCHIVE, false);                                 // архів після кроку 30: схований
  sheetShow_(ss, CH_SHEET, false);
  sheetShow_(ss, SHADOW_SHEET, false);                                  // копія журналу для захисту: завжди схована
}

function mainHasLabel_(ss, label) {
  const sh = ss.getSheetByName(MAIN_SHEET);
  return !!sh && sh.getRange(1, 1, Math.min(Math.max(sh.getLastRow(), 1), 120), 1).getValues().some(r => String(r[0]) === label);
}

/** У журналі вже є колонка «Рахунок» (AF)? Старий журнал коротший: читати за його межами не можна. */
function journalHasAccounts_(ss) {
  const j = ss.getSheetByName(JOURNAL);
  return !!j && j.getMaxColumns() >= colNum_(JC.acct) && String(j.getRange(JC.acct + J_HEAD).getValue()).indexOf('Рахунок') === 0;
}

/* ---------- версія 57 (0.6.0): ФОП на новий рік ---------- */

function fopOk57_(ss) {
  const sh = ss.getSheetByName(FOP_SHEET);
  if (!sh) return true;
  const have = sh.getRange(FOP_RATE_FIRST, 1, FOP_RATE_LAST - FOP_RATE_FIRST + 1, 1).getValues().map(r => Number(r[0]) || 0);
  return (FOP_RATES.every(r => have.indexOf(r[0]) >= 0) || have.every(x => x)) && String(sh.getRange('C20').getFormula()) !== '';
}

function stepFop57_(ss) {
  const sh = ss.getSheetByName(FOP_SHEET), y = fopRatesAdd_(ss);
  fopYearHint_(sh);
  fopYearSync_(ss);                                                       // з якого року починаємо пам'ятати позначки кварталів
  PropertiesService.getDocumentProperties().deleteProperty('fop_day');    // плани податків нового року: з новими ставками вже за 15 хв, а не завтра
  return [y.length ? 'Додано ставки на ' + y.join(', ') + ' рік (таблиця «Ставки»; ваші рядки не змінено).' : 'Ставки нового року вже були.',
    'Кожен податок рахується за ставкою свого року; після строків IV кварталу (20 лютого) рік на аркуші перейде сам, «✅» і «Сплачено вручну» минулого року не зникнуть.'];
}

/* ---------- версія 58 (0.6.0): режими сповіщень ---------- */

function quietOk58_(ss) {
  const sh = ss.getSheetByName(NOTIFY_SHEET);
  return !sh || NT_MODES.indexOf(String(sh.getRange(NT_MODE_CELL).getValue()).trim()) >= 0;
}

/** Вибори вгорі «🔔 Сповіщень» (типово «Картинка», 7:00), розклад на нову годину. Ваші «так» / «ні» й умови в таблиці лишаються (діють у режимі «Усе»). */
function stepQuiet58_(ss) {
  buildNotify_(ss);
  let slot = false;
  try { if (tgReady_() && hasTrigger_(TRG.morning)) slot = morningSlotFix_(ss); } catch (e) { /* годину поставить наступний запуск */ PropertiesService.getDocumentProperties().setProperty('nt_edit', '1'); }
  try { if (modOn_('backup') && PropertiesService.getDocumentProperties().getProperty('prot') === 'on') applyProtection_(ss); } catch (e) { /* захист не критичний */ }
  const set = ntSet_(ss);
  return ['Режим «' + set.mode + '»: ' + NT_MODE_WHAT[set.mode] + '. Година: ' + ntHour_(set.hour) + (slot ? ' (розклад переставлено)' : '') + '.',
    'Рядок, коли горить: ' + NT_VOICE_WHAT + '.',
    'Змінити: «' + NOTIFY_SHEET + '», угорі, або «🚀 Підключення», крок 2. Режим «Усе» повертає тексти й таблицю сповіщень, ваші «так» / «ні» в ній на місці.'];
}

/* ---------- версія 59 (0.7.0): мої цілі ---------- */

/** Вкладка з ціллю (чи її щоденник) за нинішньою або старою назвою: перейменовує крок 67, а попередні кроки мають бачити, що своє вже зробили. */
function goalSheet_(ss) { return ss.getSheetByName(GOAL_SHEET) || ss.getSheetByName(GOAL_SHEET_OLD); }
function goalLog_(ss) { return ss.getSheetByName(GOAL_LOG) || ss.getSheetByName(GOAL_LOG_OLD); }

function goalOk59_(ss) {
  const sh = goalSheet_(ss);
  return !!sh && !!goalLog_(ss) && goalRowOf_(sh, GOAL_LABELS.name) > 0 && (!ss.getSheetByName(SETTINGS_SHEET) || modHas_(ss, 'goal'));   // будова може бути й старішою: її ставлять наступні кроки
}

/** Вкладка «🎯 Мої цілі» першою, схований «Щоденник цілей», рядок модуля. Журналу, планів і ваших налаштувань не чіпає. */
function stepGoal59_(ss) {
  const had = !!ss.getSheetByName(GOAL_SHEET);
  buildGoal_(ss);
  buildGoalLog_(ss);
  if (ss.getSheetByName(SETTINGS_SHEET)) modBlockAdd_(ss);
  const on = modOn_('goal');
  if (!had) { try { sheetAt_(ss, GOAL_SHEET, 1); } catch (e) { /* порядок вкладок не критичний */ } }
  try { sheetsVisibility_(ss); } catch (e) { /* видимість наведе наступне оновлення */ }
  try { if (modOn_('backup') && PropertiesService.getDocumentProperties().getProperty('prot') === 'on') applyProtection_(ss); } catch (e) { /* захист не критичний */ }
  let s = null;
  try { s = goalSync_(ss); } catch (e) { PropertiesService.getDocumentProperties().setProperty('goal_due', '1'); }
  return ['Вкладка «' + GOAL_SHEET + '»' + (on ? '' : ' (схована: модуль вимкнено)') + ': впишіть, що, скільки й до коли. Дату таблиця порахує одразу.',
    s && s.win ? 'Найближча перемога вже видна: ' + namesText_(s.win.names) + ' (' + ymName_(s.win.ym) + ').' : '',
    s && s.noEnd.length ? 'Дата поки неточна: ' + goalBlind_(s) + ' (' + namesText_(s.noEnd, 5) + '). Дописати можна на «' + PAY_SHEET + '», угорі.' : '',
    'Цілі не вписано: вранці, як і досі, «Гроші до зарплати». Вимкнути зовсім: модуль «' + modName_('goal') + '» (' + MOD_WHERE + ').'];
}

/* ---------- версія 60 (0.8.0): п'ять хвилин ---------- */

function fiveOk60_(ss) { const sh = goalSheet_(ss); return !!sh && goalRowOf_(sh, FV_HEAD) > 0; }   // нинішню будову ставлять наступні кроки

/** Блок «П'ять хвилин» під датою цілі; вписана ціль лишається (goalKeep_). Журналу й планів крок не чіпає. */
function stepFive60_(ss) {
  buildGoal_(ss);
  try { if (modOn_('backup') && PropertiesService.getDocumentProperties().getProperty('prot') === 'on') applyProtection_(ss); } catch (e) { /* захист не критичний */ }
  let s = null;
  try { s = goalSync_(ss, null, { force: true }); } catch (e) { PropertiesService.getDocumentProperties().setProperty('goal_due', '1'); }
  const x = fiveGet_(), n = Number(PropertiesService.getDocumentProperties().getProperty('five_left') || 0);
  return ['«' + GOAL_SHEET + '», одразу під датою: ' + (n ? 'запитань до вас ' + n : 'нового немає') + (x.mis && x.mis.length ? ', місій на вибір ' + x.mis.length : '') + '. Відповідь у жовтій клітинці, решту зробить таблиця.',
    'Нагадування: ' + (x.when || FV_WHEN_DEF) + ', без звуку (змінити чи вимкнути: праворуч від «' + FV_HEAD + '»). На нього можна відповісти боту цифрою 1, 2 чи 3.',
    'Чернетці обрали категорію: одразу «✅ факт», без ще одного дотику. Хочете, як раніше: «Налаштування», B35 «ні».', s && s.sum ? '' : 'Цілі ще не вписано: повідомлення не приходитиме, а блок працює й так.'];
}

/* ---------- версія 61 (0.9.0): «чекаємо», а не «є» ---------- */

function waitOk61_(ss) {
  const sh = goalSheet_(ss);                                             // «Як рахуємо» довше на рядок; нинішню будову ставлять наступні кроки
  return (!ss.getSheetByName(JOURNAL) || [JC.state, JC.forecast].every(c => journalColOk_(ss, c))) && (!sh || goalRowOf_(sh, GOAL_ROAD_HEAD) - goalRowOf_(sh, GOAL_CALC_HEAD) >= 10);
}

/**
 * Журнал: формули M і K, статус «⏳ чекаємо» у списку E, колір; плани «мені винні» і ваші плани надходжень, яких немає на «Регулярних», стають «⏳ чекаємо».
 * Дати, суми й категорії не змінюються. Прогноз після кроку менший рівно на ці суми: крок каже, які.
 */
function stepWait61_(ss) {
  const j = ss.getSheetByName(JOURNAL), out = [];
  if (j) {
    const fs = journalFormulas_();
    [JC.state, JC.forecast].filter(c => !journalColOk_(ss, c)).forEach(c => {
      const rows = [];
      for (let r = J_FIRST; r <= J_LAST; r++) rows.push([rowF_(fs[c], r)]);
      setF_(j.getRange(J_FIRST, colNum_(c), rows.length, 1), rows);
    });
    j.getRange('E' + J_FIRST + ':E' + J_LAST).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(STATUSES).setAllowInvalid(true).build());
    journalForecastLook_(j); journalColors_(j);
    const reg = ss.getSheetByName(REG_SHEET), rules = reg ? regList_(ss) : [], types = catTypes_(ss), today = todayKey_(ss), rows = readJournal_(ss), lent = {};
    rules.filter(r => r.kind === RK.lent).forEach(r => { lent[r.name] = true; });
    const turned = rows.filter(o => !o.blank && o.e === STATUS_REG && o.d.indexOf(REG_TAG) === 0 && lent[planName_(o)]);
    turned.forEach(o => { j.getRange(o.row, colNum_(JC.status)).setValue(STATUS_WAIT); o.e = STATUS_WAIT; });
    const before = {}; rows.forEach(o => { before[o.row] = o.e; });
    waitSync_(ss, rows, rules, types, today);
    const all = turned.concat(rows.filter(o => o.e === STATUS_WAIT && before[o.row] !== STATUS_WAIT));
    out.push(all.length ? '⏳ Тепер «' + STATUS_WAIT + '»: ' + all.length + ' ' + plural_(all.length, 'рядок', 'рядки', 'рядків') + ' на ' + money0_(all.reduce((a, o) => a + (Number(o.b) || 0), 0)) + ': ' +
      all.slice(0, 6).map(o => waitName_(o) + ' ' + money0_(o.b) + ' (' + dd_(o.key) + ')').join('; ') + (all.length > 6 ? '; …' : '') + '. Прогноз став на ці суми обережнішим.' : 'Таких рядків зараз немає.');
    out.push('Зарплату й інші щомісячні надходження з «' + REG_SHEET + '» прогноз рахує, як і раніше. Певні, що гроші прийдуть саме тоді: поставте рядку статус «' + STATUS_PLAN + '», і він знову в прогнозі.');
    out.push('Дата минула, а грошей немає: «П\'ять хвилин» спитають нову дату, без докорів.');
  }
  if (ss.getSheetByName(GOAL_SHEET) && !goalLaid_(ss.getSheetByName(GOAL_SHEET))) buildGoal_(ss);
  try { if (modOn_('backup') && PropertiesService.getDocumentProperties().getProperty('prot') === 'on') applyProtection_(ss); } catch (e) { /* захист не критичний */ }
  try { goalSync_(ss, null, { force: true }); } catch (e) { PropertiesService.getDocumentProperties().setProperty('goal_due', '1'); }
  return out;
}

/* ---------- версія 62 (0.9.1): друга робота окремо ---------- */

function workOk62_(ss) {
  const sh = goalSheet_(ss);
  const row = sh ? goalRowOf_(sh, GOAL_CALC_HEAD) - 2 : 0;                // рядок галочки під ціллю; нинішню будову ставлять наступні кроки
  return (!sh || (row > 0 && [WORK_OFFER, WORK_ON].some(t => String(sh.getRange(row, 2).getValue()).indexOf(t) === 0))) && (!ss.getSheetByName(SETTINGS_SHEET) || modHas_(ss, 'work')) && (!modOn_('work') || workLaid_(ss.getSheetByName(WORK_SHEET)));
}

/** Рядок модуля (типово «ні») і галочка на «🎯 Мої цілі»; саму вкладку ставить модуль, коли його ввімкнено. Журналу й планів не чіпає. */
function stepWork62_(ss) {
  if (ss.getSheetByName(GOAL_SHEET) && !goalLaid_(ss.getSheetByName(GOAL_SHEET))) buildGoal_(ss);
  if (ss.getSheetByName(SETTINGS_SHEET)) modBlockAdd_(ss);
  if (modOn_('work')) workApply_(ss, true); else workSwitch_(ss);
  try { sheetsVisibility_(ss); } catch (e) { /* видимість наведе наступне оновлення */ }
  try { if (modOn_('backup') && PropertiesService.getDocumentProperties().getProperty('prot') === 'on') applyProtection_(ss); } catch (e) { /* захист не критичний */ }
  try { goalSync_(ss, null, { force: true }); } catch (e) { PropertiesService.getDocumentProperties().setProperty('goal_due', '1'); }
  return [modOn_('work') ? 'Вкладка «' + WORK_SHEET + '» на місці.' : 'Галочка: «' + GOAL_SHEET + '», рядок «' + WORK_OFFER + '» (одразу під ціллю; є і в «🚀 Підключенні», крок 5). Без неї нічого не змінюється.',
    'Завдання це чотири клітинки: що, матеріали, заробіток, коли заплатять. Відповідь одразу: чи в межі й що станеться з датою цілі. Гроші за нього стоять «' + STATUS_WAIT + '», доки не прийдуть.'];
}

/* ---------- версія 63 (0.10.0): запас ---------- */

function payOk63_(ss) { const sh = goalSheet_(ss); return !sh || goalRowOf_(sh, RES_HEAD) > 0; }   // вкладку з формою ставить крок 66, нинішню будову «Моїх цілей» наступні кроки

/** Блок «Запас» на «🎯 Мої цілі» (вписане лишається). «Регулярних» і журналу не чіпає. */
function stepPay63_(ss) {
  if (ss.getSheetByName(GOAL_SHEET) && !goalLaid_(ss.getSheetByName(GOAL_SHEET))) buildGoal_(ss);
  try { sheetsVisibility_(ss); } catch (e) { /* видимість наведе наступне оновлення */ }
  try { if (modOn_('backup') && PropertiesService.getDocumentProperties().getProperty('prot') === 'on') applyProtection_(ss); } catch (e) { /* захист не критичний */ }
  try { goalSync_(ss, null, { force: true }); } catch (e) { PropertiesService.getDocumentProperties().setProperty('goal_due', '1'); }
  return ['Запас: на «' + GOAL_SHEET + '» під ціллю оберіть окрему банку й скільки туди йде щомісяця. Непланова покупка: увечері один тихий рядок, що її оплатить. Не вписали: нічого не змінюється.'];
}

/* ---------- версія 64 (1.0.0): усі цілі разом ---------- */

function goalsOk64_(ss) { const sh = goalSheet_(ss); return !sh || goalRowOf_(sh, GM_HEADS[0]) > 0 || goalRowOf_(sh, GM_HEADS_OLD[0]) > 0; }   // нинішню будову ставлять наступні кроки

/** Блоки ще трьох цілей (сховані, доки не поставите «➕ Ще одна ціль»); вписане лишається. Журналу й «Регулярних» не чіпає. */
function stepGoals64_(ss) {
  if (ss.getSheetByName(GOAL_SHEET) && !goalLaid_(ss.getSheetByName(GOAL_SHEET))) buildGoal_(ss);
  try { if (modOn_('backup') && PropertiesService.getDocumentProperties().getProperty('prot') === 'on') applyProtection_(ss); } catch (e) { /* захист не критичний */ }
  let s = null;
  try { s = goalSync_(ss, null, { force: true }); } catch (e) { PropertiesService.getDocumentProperties().setProperty('goal_due', '1'); }
  return ['«' + GOAL_SHEET + '», під головною ціллю: галочка «' + GM_ADD + '». Впишіть, що, скільки і яку частку вільних віддаєте: у кожної цілі буде своя дата, а головній лишиться решта. Одна ціль: нічого не змінюється.',
    s && s.date ? 'Дата головної цілі: ' + ymName_(s.date.slice(0, 7)) + '.' : '',
    'Разові плани наступних місяців («' + JOURNAL + '») тепер теж рухають дату цілі.'];
}

/* ---------- версія 65 (1.0.1): дрібне, що псувало довіру до цифр ---------- */

function tailsOk65_(ss) {
  const sh = ss.getSheetByName(REG_SHEET);
  return !sh || !regIsX_(sh) || [REG_LIM_FIRST, REG_LIM_FIRST + 1].every(r => String(sh.getRange(r, colNum_(RL.state)).getFormula()).indexOf('давнє?') > 0);
}

/** Формула стану двох лімітів Mono, «дата?» біля вже вписаного «Доступно», напис «Історії місяців». Ваших цифр і журналу не чіпає. */
function stepTails65_(ss) {
  const sh = ss.getSheetByName(REG_SHEET), h = ss.getSheetByName(HISTORY_SHEET), out = [];
  if (sh && regIsX_(sh)) {
    [REG_LIM_FIRST, REG_LIM_FIRST + 1].forEach(r => { setF_(sh.getRange(r, colNum_(RL.used), 1, 3), regLimitF_(r)); regLimitDay_(sh, r, ''); });
    out.push('«' + REG_SHEET + '», «Доступно в Mono»: поруч з числом видно день, коли його вписано; біля давнього «дата?»: впишіть свіже із застосунку.');
  }
  if (h) h.getRange(2, 1).setValue(H_NOTE);
  out.push('1-го числа таблиця звіряє з журналом ще й попередній місяць «Історії», тож підсумок порівнює зі свіжими цифрами.');
  out.push('План, закритий фактом, якого вже немає (видалили чи дали іншу категорію), знову стане планом: «П\'ять хвилин» спитають, чи сплачено.');
  return out;
}

/* ---------- версія 66 (1.1.0): «💳 Платежі» замість полотна цифр ---------- */

function paymentsOk66_(ss) { const old = ss.getSheetByName(PAY_SHEET_OLD), sh = ss.getSheetByName(PAY_SHEET); return !!sh && goalRowOf_(sh, PAY_ALL_T) > 0 && (!old || old.isSheetHidden()); }   // нинішню будову ставлять наступні кроки

/**
 * «➕ Платіж» стає «💳 Платежі» (вписане у форму лишається), «Регулярні» ховаються й працюють, як раніше. Рядків, журналу й планів не чіпає.
 * Є обидві вкладки (код повертали на старішу версію): стару ховаємо, не видаляємо.
 */
function stepPayments66_(ss) {
  const dp = PropertiesService.getDocumentProperties(), old = ss.getSheetByName(PAY_SHEET_OLD), reg = ss.getSheetByName(REG_SHEET), had = !!ss.getSheetByName(PAY_SHEET), out = [];
  if (old && !had) old.setName(PAY_SHEET);
  if (reg && regIsX_(reg)) try { limDaysRead_(ss, reg, dp); } catch (e) { /* біля «Доступно» буде «дата?» */ }
  buildPay_(ss);
  if (!old && !had) { try { sheetAt_(ss, PAY_SHEET, [GOAL_SHEET, WORK_SHEET].filter(n => !!ss.getSheetByName(n)).length + 1); } catch (e) { /* порядок вкладок не критичний */ } }
  if (ss.getSheetByName(REG_ARCH_SHEET)) ss.getSheetByName(REG_ARCH_SHEET).getRange(1, 1).setValue(REG_ARCH_NOTE);
  payTexts_(ss);
  try { sheetsVisibility_(ss); } catch (e) { /* видимість наведе наступне оновлення */ }
  try { if (modOn_('backup') && dp.getProperty('prot') === 'on') applyProtection_(ss); } catch (e) { /* захист не критичний */ }
  if (reg && ss.getSheetByName(JOURNAL)) try {
    const x = plData_(ss);
    payDraw_(ss);
    out.push(PL_GROUPS.filter(g => x.g[g[0]].n > 0).map(g => g[1] + ': ' + x.g[g[0]].n).join(' · '));
  } catch (e) { /* список: наступна синхронізація планів */ dp.setProperty('reg_edit', String(Date.now())); }
  return ['«' + PAY_SHEET + '»: угорі, скільки ще платити до кінця місяця, і три найближчі платежі з галочкою «сплачено». Нижче групи: торкніться галочки, і група розгорнеться. Жовте можна міняти просто тут.'].concat(out.filter(Boolean),
    ['Сплачене, закрите й вимкнене саме йде в «Архів»; повернути: галочка. «' + REG_SHEET + '» сховано: показати можна останньою галочкою на вкладці. Жоден ваш рядок не змінено.']);
}

/** Підписи, які пише лише будова аркуша й які досі посилались на «Регулярні»: нинішнім текстом. Вписаного не чіпає. */
function payTexts_(ss) {
  const soft = (name, f) => { try { const sh = ss.getSheetByName(name); if (sh) f(sh); } catch (e) { /* підпис не критичний */ } };
  soft(JOURNAL, sh => sh.getRange(J_HEAD, colNum_(JC.forecast)).setNote(K_NOTE));
  soft(PF_SHEET, () => buildPlanFact_(ss));                               // лише заголовок
  soft(GOAL_SHEET, sh => { if (!goalLaid_(sh)) return; sh.getRange(GL.jar, 1).setNote(GOAL_NOTES.jar); sh.getRange(GL.note, 1).setValue(GOAL_NOTE); RES_KEYS.forEach(k => { if (RES_NOTES[k]) sh.getRange(GL[k], 1).setNote(RES_NOTES[k]); }); });
  soft(NOTIFY_SHEET, sh => {
    const c = sh.getRange(NT_FIRST, 1, NT.length, NT_ID_COL).getValues();
    c.forEach((r, i) => { const x = NT.find(y => y.id === String(r[NT_ID_COL - 1])); if (x && String(r[2]) !== x.what) sh.getRange(NT_FIRST + i, 3).setValue(x.what); });
  });
  soft(SETTINGS_SHEET, () => modWhatFix_(ss));
}

/* ---------- версія 67 (1.2.0): «Доповнити», «Мої цілі» ---------- */

function fillOk67_(ss) {
  const old = ss.getSheetByName(GOAL_SHEET_OLD), log = ss.getSheetByName(GOAL_LOG_OLD), sh = ss.getSheetByName(GOAL_SHEET);
  return payLaid_(ss.getSheetByName(PAY_SHEET)) && (!sh || goalLaid_(sh)) && (!old || (!!sh && old.isSheetHidden())) && (!log || (!!ss.getSheetByName(GOAL_LOG) && log.isSheetHidden())) &&
    !modOld_(ss);
}
/** У блоці модулів ще стоїть стара назва модуля? */
function modOld_(ss) { const b = modBlock_(ss); return !!b && b.sh.getRange(b.first, 1, MODS.length, 1).getValues().some(r => MODS.some(m => m.was && m.was === String(r[0]))); }

/**
 * «Доповнити» вгорі «💳 Платежів», «🎯 Мої цілі» замість «Моя мета» (вкладка, щоденник, модуль, підписи), блок «Моє бачення»; вписане вами лишається. «Регулярних», журналу й планів
 * не чіпає. Є обидві вкладки (код повертали на старішу версію): вписане беремо зі старої, вона новіша; чого там немає, з нинішньої; стару ховаємо, не видаляємо.
 */
function stepFill67_(ss) {
  const dp = PropertiesService.getDocumentProperties(), old = ss.getSheetByName(GOAL_SHEET_OLD), now = ss.getSheetByName(GOAL_SHEET), log = ss.getSheetByName(GOAL_LOG_OLD), out = [], both = !!old && !!now;
  if (both && !old.isSheetHidden()) {
    const keep = goalKeepBoth_(goalKeep_(old), goalKeep_(now));
    if (!goalLaid_(now)) buildGoal_(ss);
    goalPut_(now, keep);
    old.hideSheet();
  } else if (old || (now && !goalLaid_(now))) buildGoal_(ss);              // перейменує сама
  if (log) { if (ss.getSheetByName(GOAL_LOG)) log.hideSheet(); else { log.setName(GOAL_LOG); log.getRange(1, 1, 1, GOAL_LOG_COLS.length).setValues([GOAL_LOG_COLS]); } }
  if (modOld_(ss)) modBlockAdd_(ss);                                      // «так» / «ні» лишаються
  if (!payLaid_(ss.getSheetByName(PAY_SHEET))) buildPay_(ss);
  payTexts_(ss); goalWords_(ss, dp);
  try { sheetsVisibility_(ss); } catch (e) { /* видимість наведе наступне оновлення */ }
  try { if (modOn_('backup') && dp.getProperty('prot') === 'on') applyProtection_(ss); } catch (e) { /* захист не критичний */ }
  try { goalSync_(ss, null, { force: true }); } catch (e) { dp.setProperty('goal_due', '1'); }
  let n = 0;
  if (ss.getSheetByName(REG_SHEET) && ss.getSheetByName(JOURNAL)) try { const x = plData_(ss, null, false); n = x.g.fill.n; payDraw_(ss); } catch (e) { /* список: наступна синхронізація планів */ dp.setProperty('reg_edit', String(Date.now())); }
  out.push('«' + PAY_SHEET + '», угорі: ' + (n ? 'група «Доповнити», рядків ' + n + '. Біля кожного платежу впишіть, як бачите в Mono: назву й повну ціну разом, ' + FILL_EX + '. Кількість платежів, сплачене й залишок порахую.' :
    'з\'явиться група «Доповнити», щойно прийде перший платіж нової покупки частинами: назву й повну ціну вписують однією клітинкою. Зараз усе є.'));
  out.push('Вкладка «' + GOAL_SHEET + '»: нова назва, вписане на місці. Блок «' + VIS_HEAD + '»: одне речення й до трьох принципів; порожньо: нічого не змінюється.');
  out.push('«П\'ять хвилин»: про борги більше не питають, лише про нове, до ' + FV_N + ' відповідей на тиждень.');
  return out;
}

/** Слово «ціль» там, де старіша версія записала «мета»: підписи, які пише лише будова аркуша, вибір пріоритету й пам'ять «П'яти хвилин». Вписаного вами не чіпає. */
function goalWords_(ss, dp) {
  const soft = (name, f) => { try { const sh = ss.getSheetByName(name); if (sh) f(sh); } catch (e) { /* підпис не критичний */ } };
  soft(NOTIFY_SHEET, sh => { if (/мет[аи] /.test(String(sh.getRange(2, 3).getFormula()))) buildNotify_(ss); });   // опис режимів угорі; ваші вибори лишаються
  soft(REG_SHEET, sh => { if (savingsOk_(sh) && String(sh.getRange(SAV_HEAD, colNum_(RS.goal)).getValue()) !== SAV_COLS[3]) savingsBuild_(sh); });
  soft(SETTINGS_SHEET, sh => {
    const c = sh.getRange(SET.prio), v = String(c.getValue()), last = ADV_PRIO[ADV_PRIO.length - 1];
    if (String(sh.getRange(26, 1).getValue()) !== ADV_RULES_HEAD) return;
    c.clearDataValidations();
    if (v.indexOf('відкладати на мету') === 0) c.setValue(last);
    c.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(ADV_PRIO).setAllowInvalid(false).build());
  });
  soft(WORK_SHEET, sh => { if (workLaid_(sh) && / мет[ауи]/.test(String(sh.getRange(WK.note, 1).getValue()))) buildWork_(ss); });
  const x = fiveGet_(), s = JSON.stringify(x), t = s.replace(/ на мету/g, ' на ціль').replace(/Дата мети/g, 'Дата цілі').replace(/Мета (ближче|далі)/g, 'Ціль $1').replace(/мета (ближче|далі)/g, 'ціль $1');
  if (t !== s) dp.setProperty(FV_PROP, t);
}

/** Дні, коли вписано «Доступно в Mono», з формату клітинки («41 000 · 10.03»): версія 1.0.1 тримала їх лише там. Рік: останній такий день, що вже був. */
function limDaysRead_(ss, reg, dp) {
  if (dp.getProperty(REG_LIM_DAY)) return;
  const today = todayKey_(ss), o = {};
  [REG_LIM_FIRST, REG_LIM_FIRST + 1].forEach(r => { const m = /(\d\d)\.(\d\d)/.exec(String(reg.getRange(r, colNum_(RL.avail)).getNumberFormat())), k = m ? today.slice(0, 4) + '-' + m[2] + '-' + m[1] : ''; o[r] = !k ? '' : k <= today ? k : (Number(k.slice(0, 4)) - 1) + k.slice(4); });
  dp.setProperty(REG_LIM_DAY, JSON.stringify(o));
}

/** Аркуші в зручному порядку; порожній стартовий аркуш прибрати. */
function tidySheets_(ss) {
  const ours = SHEET_ORDER.filter(n => !!ss.getSheetByName(n));
  ss.getSheets().filter(s => ours.indexOf(s.getName()) < 0 && s.getLastRow() === 0 && s.getLastColumn() === 0).forEach(s => { if (ss.getSheets().length > 1) ss.deleteSheet(s); });
  if (ss.setActiveSheet && ss.moveActiveSheet) ours.forEach((n, i) => { ss.setActiveSheet(ss.getSheetByName(n)); ss.moveActiveSheet(i + 1); });
  sheetsVisibility_(ss);
}

/* ---------- свіжа копія шаблону (версія 0.6.0) ---------- */

/** Позначки кроків у властивостях документа (без них крок вважався б незробленим). prot: лише «off» (захист зняли самі). */
const COPY_FLAGS = ['reg_ex', 'reg_ex2', 'reg_ex3', 'rules_v13', 'shops_v21', 'tax_v23', 'reg_style_v25', 'jfix_v26', 'rate_v27', 'grace_rule', 'refund_fix', 'parts_v52', 'own_v53',
  'compat_v54', 'hints_v56', 'start_layout', 'ch_shape'];

/** Версію таблиці й позначки кроків: у сховану клітинку поруч з міткою шаблону. Пише лише змінене. */
function copyStamp_(ss, v) {
  const s = ss.getSheetByName(SETTINGS_SHEET), dp = PropertiesService.getDocumentProperties(), f = {};
  if (!s || !(v > 0)) return;
  COPY_FLAGS.forEach(k => { const x = dp.getProperty(k); if (x) f[k] = x; });
  if (dp.getProperty('prot') === 'off') f.prot = 'off';
  const t = JSON.stringify({ v: v, f: f }), c = s.getRange(SET_COPY_CELL);
  if (String(c.getValue()) !== t) c.setValue(t).setFontColor('#ffffff');
}

/** Свіжа копія (властивостей ще немає, а клітинка є): версія, позначки кроків і стан модулів з аркуша. → true, якщо це вона */
function copyAdopt_(ss, dp) {
  if (dp.getProperty('schema_v')) return false;
  const s = ss.getSheetByName(SETTINGS_SHEET);
  let x = null;
  try { x = JSON.parse(String(s.getRange(SET_COPY_CELL).getValue() || 'null')); } catch (e) { return false; }
  const v = Number(x && x.v), p = {};
  if (!(v > 0) || v > schemaLast_()) return false;
  COPY_FLAGS.concat('prot').forEach(k => { if (x.f && x.f[k]) p[k] = String(x.f[k]).slice(0, 40); });
  p.schema_v = String(v);
  const mods = modRead_(ss);
  if (mods) { p.mods = JSON.stringify(mods); MODS_CACHE_ = mods; }          // аркуші вже в цьому стані: застосовувати наново не треба
  dp.setProperties(p);
  try { copyStart_(ss, s); } catch (e) { /* дату можна змінити на «Налаштуваннях», B4 */ }
  return true;
}

/** Облік у свіжій копії починається з цього місяця, а не з того, коли збирали шаблон. У журналі вже щось є (копія вашої таблиці): дату не чіпаємо. */
function copyStart_(ss, set) {
  const j = ss.getSheetByName(JOURNAL), tz = ss.getSpreadsheetTimeZone(), first = todayKey_(ss).slice(0, 7) + '-01';
  if (!j || !(dateKey_(set.getRange(SET.start).getValue(), tz) < first) || j.getRange(J_FIRST, 1, J_LAST - J_FIRST + 1, 3).getValues().some(r => !r.every(blank_))) return false;
  set.getRange(SET.start).setValue(Utilities.parseDate(first, tz, 'yyyy-MM-dd'));
  return true;
}

/* ---------- запуск кроків ---------- */

/**
 * Код змінився, а кроки ще не звірили будову таблиці (версія 0.7.0). Так буває і без нових кроків: код повернули на старішу версію чи знову поставили новішу, а вкладка
 * лишилась від іншої. Тоді schemaTick_ проходить кроки ще раз: зроблене лише відмічає, чужу будову ставить свою, вписане вами переносить.
 */
function codeNew_() { const v = PropertiesService.getDocumentProperties().getProperty('mbs_version'); return !!v && v !== TEMPLATE_VERSION; }

/** З mbsTick: є нові кроки → копія й кроки по черзі. true: щось застосовано. */
function schemaTick_(ss) {
  const dp = PropertiesService.getDocumentProperties();
  if (Number(dp.getProperty('schema_v') || 0) >= schemaLast_() && !codeNew_()) {
    try { settingsVersionSync_(ss); } catch (e) { /* «Шаблон: версія»: наступного разу */ }   // версія 0.5.21 (B-07): з кожною версією коду
    return false;
  }
  const fail = jsonProp_(dp, 'schema_fail');
  if (fail && fail.to === schemaLast_() && Date.now() - Number(fail.t || 0) < SCHEMA_RETRY_MS) return false;
  return !!schemaRun_(ss).ran;
}

/**
 * Застосовує кроки після поточної версії. Зроблені лише відмічає. Перед першим справжнім кроком у таблиці з даними: копія.
 * Крок упав: версія лишається на попередньому, причина в «🩺 Стан таблиці» і в Telegram.
 */
function schemaRun_(ss, opt) {
  guard_(ss, !!(opt && opt.allowEmpty));
  journalTouch_();                                                       // кроки можуть писати в журнал: копія для захисту звірить (версія 0.5.22, фаза 2)
  const dp = PropertiesService.getDocumentProperties();
  let lock = null;
  try { lock = LockService.getDocumentLock(); } catch (e) { lock = null; }
  if (lock && !lock.tryLock(1000)) return { ran: false, lines: ['⚠️ Оновлення таблиці вже йде, спробуйте за хвилину.'] };
  try {
    dp.deleteProperty('fsep'); FSEP_ = null;                          // регіон таблиці могли змінити: роздільник формул визначимо заново
    const fresh = copyAdopt_(ss, dp);                                  // свіжа копія шаблону: старі кроки вже зроблено, а копії на Диск не треба (є те, з чого копіювали)
    const from = Number(dp.getProperty('schema_v') || 0), hadData = !!ss.getSheetByName(JOURNAL);
    const rep = { t: Date.now(), from: from, to: from, steps: [], backup: null, err: '' };
    const cut = jsonProp_(dp, SCHEMA_REP_PROP), was = cut && cut.part && cut.to === from && Date.now() - cut.t < 24 * 3600 * 1000 ? cut : null;   // версія 1.1.0: минулий запуск обірвався посередині
    const repPut = part => {                                             // звіт для «🩺 Стану таблиці», після кожного кроку: Google обриває запуск на шостій хвилині
      if (!hadData || fresh) return;
      try { dp.setProperty(SCHEMA_REP_PROP, schemaRep_(Object.assign({}, rep, was ? { from: was.from, steps: was.steps.concat(rep.steps) } : {}), part)); } catch (e) { /* без звіту в «Стані таблиці» */ }
    };
    let ran = false;
    for (const s of STEPS) {
      let done = false;
      try { done = !!s.done(ss); } catch (e) { done = false; }
      if (s.v <= from && done) continue;
      if (done) { rep.steps.push({ v: s.v, title: s.title, lines: ['уже було'] }); }
      else {
        if (hadData && !fresh && !rep.backup) {
          try { const c = backup_(ss, 'ручна'); rep.backup = { name: c.name, url: c.url }; }
          catch (e) { rep.err = 'копію перед змінами зробити не вдалося (' + String(e && e.message || e) + '), нічого не змінено'; break; }
        }
        try { rep.steps.push({ v: s.v, title: s.title, lines: (s.auto(ss) || []).filter(Boolean) }); ran = true; }
        catch (e) { rep.err = 'крок ' + s.v + ' «' + s.title + '»: ' + String(e && e.message || e); break; }
      }
      if (s.v > rep.to) { rep.to = s.v; dp.setProperty('schema_v', String(s.v)); }
      if (!done) repPut(true);
    }
    if (ran && !hadData) { try { tidySheets_(ss); } catch (e) { /* порядок аркушів не критичний */ } }     // лише перше збирання
    try { copyStamp_(ss, rep.to); } catch (e) { /* копія пройде кроки сама, як раніше */ }
    const keep = steps => dp.setProperties(Object.assign({ schema_last: JSON.stringify(Object.assign({}, rep, { steps: steps })) }, rep.err ? {} : { mbs_version: TEMPLATE_VERSION }));   // помилка: спробуємо ще раз за 6 год
    try { keep(rep.steps); } catch (e) { keep(rep.steps.map(s => ({ v: s.v, lines: [] }))); }                  // версія 1.0.1: багато кроків за раз, а Google обіцяє лише 9 КБ на значення
    if (ran) repPut(!!rep.err);
    if (rep.err) dp.setProperty('schema_fail', JSON.stringify({ t: rep.t, to: schemaLast_(), msg: rep.err }));
    else dp.deleteProperty('schema_fail');
    if ((ran && hadData && !fresh) || rep.err) {
      try { if (tgReady_() && !ntSkip_(ss, 'update', { err: !!rep.err })) { tgSend_(schemaTg_(rep)); ntMark_(ss, 'update', '✅ версія ' + rep.to); } } catch (e) { /* звіт і так у «🩺 Стан таблиці» */ }
    }
    return { ran: ran, rep: rep, lines: schemaReport_(rep) };
  } finally { if (lock) lock.releaseLock(); }
}

/**
 * Чиста функція (версія 0.7.0): що зробило останнє оновлення, для «🩺 Стану таблиці»: режими «Картинка» і «Тиша» такого звіту в Telegram не надсилають.
 * До восьми останніх кроків (оновились одразу на кілька версій: видно всі), з кожного до п'яти рядків; довгий звіт коротшає: властивість
 * Google вміщає 9 КБ. part: оновлення ще не завершено, наступний запуск допише сюди свої кроки.
 */
const SCHEMA_REP_PROP = 'schema_rep';
function schemaRep_(rep, part) {
  const did = rep.steps.filter(s => s.lines.length && s.lines[0] !== 'уже було').slice(-8);
  const cut = k => JSON.stringify(Object.assign({ t: rep.t, from: rep.from, to: rep.to, steps: did.map(s => ({ v: s.v, lines: s.lines.slice(0, k).map(x => String(x).slice(0, 320)) })) }, part ? { part: 1 } : {}));
  return [5, 3, 2].map(cut).find(x => x.length <= 4300) || cut(1);
}
/** Ті самі рядки для вікна (HTML): [] : оновлень ще не було. */
function schemaRepLines_(ss) {
  const r = jsonProp_(PropertiesService.getDocumentProperties(), SCHEMA_REP_PROP);
  return !r || !r.steps ? [] : ['<b>Останнє оновлення ' + Utilities.formatDate(new Date(r.t), ss.getSpreadsheetTimeZone(), 'dd.MM HH:mm') + ': ' + r.from + ' → ' + r.to + '</b>']
    .concat(r.steps.map(s => s.v + ' · ' + s.lines.map(esc_).join('<br>')));
}

function schemaReport_(rep) {
  const out = [(rep.err ? '⚠️ Оновлення зупинилось на версії <b>' : '✅ Таблиця має версію <b>') + rep.to + '</b>' + (rep.from !== rep.to ? ' (було ' + rep.from + ')' : '') + '.'];
  if (rep.backup) out.push('💾 Копія перед змінами: ' + link_(rep.backup.url, rep.backup.name));
  rep.steps.forEach(s => out.push('<b>' + s.v + ' · ' + esc_(s.title) + '</b><br>' + s.lines.map(esc_).join('<br>')));
  if (rep.err) out.push('⚠️ ' + esc_(rep.err) + '<br>Сам спробує ще раз за 6 год або одразу: «🧰 Ще → 🛠 Оновлення таблиці → ⬆️ Оновити зараз».');
  return out;
}

function schemaTg_(rep) {
  const out = [(rep.err ? '⚠️ <b>Оновлення таблиці зупинилось</b> на версії ' : '🛠 <b>Таблицю оновлено</b> до версії ') + rep.to + (rep.from !== rep.to ? ' (було ' + rep.from + ')' : '')];
  rep.steps.forEach(s => out.push('• ' + s.v + ' ' + esc_(s.title) + ': ' + esc_(s.lines[0] || 'готово')));
  if (rep.backup) out.push('💾 Копія перед змінами: ' + esc_(rep.backup.name));
  if (rep.err) out.push('⚠️ ' + esc_(rep.err));
  return out.join('\n');
}

/* ---------- меню ---------- */

function schemaUpdateNow() {
  if (!menuOk_('🛠 Оновлення таблиці')) return;
  show_('🛠 Оновлення таблиці', schemaRun_(SpreadsheetApp.getActive()).lines);
}

/** Версія 0.5.29 (B-68): рядок «Стану таблиці» про ФОП без групи (або ''). */
function fopAskLine_(ss) {
  try {
    const need = fopNeedGroup_(ss, readJournal_(ss)), y = todayKey_(ss).slice(0, 4), sh = ss.getSheetByName(FOP_SHEET);
    if (need) return '⚠️ ' + need.text;
    if (!modOn_('fop') || !sh || !fopList_(ss).length || sh.getRange(FOP_RATE_FIRST, 1, FOP_RATE_LAST - FOP_RATE_FIRST + 1, 1).getValues().some(r => String(r[0]) === y)) return '';
    return '⚠️ Ставок ФОП на ' + y + ' рік на аркуші «' + FOP_SHEET + '» немає: рахую за найновішим рядком. Оновіть шаблон або додайте рядок цього року.';
  } catch (e) { return ''; }
}

/** Усе про стан таблиці в одному вікні. */
function tableStatus() {
  if (!menuOk_('🩺 Стан таблиці')) return;
  const ss = SpreadsheetApp.getActive(), dp = PropertiesService.getDocumentProperties(), perms = permsMissing_();
  const sec = (t, l) => ['<b>' + t + '</b>'].concat(l.filter(Boolean)).join('<br>');
  const cur = Number(dp.getProperty('schema_v') || 0), fail = jsonProp_(dp, 'schema_fail'), cs = checkState_(ss);
  const ver = ['Код шаблону: ' + TEMPLATE_VERSION + ' · версія таблиці: <b>' + cur + '</b> з ' + schemaLast_() + (cur >= schemaLast_() ? ' ✓' : ': нові кроки застосуються самі протягом 15 хв'),
    verLines_(ss, true).join('<br>'),
    fail && fail.to === schemaLast_() ? '⚠️ Оновлення зупинилось: ' + esc_(fail.msg) : '',
    hasTrigger_(TRG.tick) ? '' : '⚠️ Розкладу немає: «🧰 Ще → 🛠 Оновлення таблиці → ⬆️ Оновити зараз».',
    'Роздільник у формулах: «' + esc_(fsep_(ss)) + '» · часовий пояс: ' + esc_(ss.getSpreadsheetTimeZone()),
    'Код відкритий: ' + link_(REPO_URL, 'github.com/VladyYerys/monitoring-budgets') + ' (MIT).'];
  show_('🩺 Стан таблиці', [supportButton_(ss),
    perms ? '⚠️ <b>Google дав не всі дозволи</b>' + (perms.names.length ? ': бракує ' + perms.names.map(esc_).join('; ') : '') + '. ' + (perms.url ? link_(perms.url, 'Відкрити екран згоди') : 'Відкрийте «🚀 Підключення»') + ' і поставити всі галочки.' : '',
    sec('🛠 Версія', ver), schemaRepLines_(ss).join('<br>'),
    sec('✔️ Перевірка', cs.none ? ['аркуша немає'] : cs.bad.length ? ['⚠️ ' + cs.bad.length + ': ' + cs.bad.map(esc_).join('; ')] : ['усе OK (' + cs.ok + ')']),
    sec('⏱ Швидкість', perfStatusLines_(ss)),                           // версія 0.5.22: скільки тривають запуски скрипта
    sec('💾 Копії', backupStatusLines_(ss)), sec('🏦 Імпорт з банку', bankStatusLines_(ss)), sec('📨 Telegram', tgStatusLines_(ss)),
    sec('📆 Календар платежів', calLines_(ss)), sec('🛡 Захист', [protectionOn_(ss) ? 'з попередженням ✓' : 'вимкнено']),
    sec('🧩 Модулі', modLines_().concat(['Змінити: ' + MOD_WHERE + '.', fopAskLine_(ss), rctLine_(ss)])), sec('🤖 Радник Gemini', advisorLines_(ss))]);
}
