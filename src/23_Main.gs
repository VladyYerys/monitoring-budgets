/** 23_Main.gs: «Головне»: головні цифри підписами (службовий аркуш для Telegram, шапки журналу, звітів); коротка шапка над журналом. */

/*
 * Колонка A: підпис, B: значення (формула), C: що це. Telegram, звіти й «Перевірка» читають значення за підписом
 * (mainByLabel_), тож рядки можна переставляти, а підписи міняти не варто.
 * Звідки: «Дні» (картка, борг, ліміт, «мої», прогнози) і журнал (місяць, чернетки, червоні рядки).
 * Графіки й плитки тепер на «Charts» і «charts_mob» (28_Dash.gs); «Головне» сховане разом зі службовими аркушами.
 * Таблиця E3:G15: витрати по місяцях року (план і факт) з «Місяців».
 */

const MAIN_FIRST = 4;
const MAIN_TABLE_COL = 5;                                 // E: витрати по місяцях (місяць, план, факт)

function dayAt_(col, x) {
  const last = DAYS_FIRST + DAYS_ROWS - 1;
  return 'IFERROR(INDEX(\'' + DAYS_SHEET + '\'!$' + col + '$' + DAYS_FIRST + ':$' + col + '$' + last + ',MATCH(' + x + ',\'' + DAYS_SHEET + '\'!$A$' +
    DAYS_FIRST + ':$A$' + last + ',0)),"")';
}

/** [підпис, формула, формат, пояснення]. */
function mainRows_() {
  const A = J_RANGE(JC.date), m0 = '(EOMONTH(TODAY(),-1)+1)', m1 = 'EOMONTH(TODAY(),0)';
  const inMonth = A + ',">="&' + m0 + ',' + A + ',"<="&' + m1 + ',' + J_RANGE(JC.acctKind) + ',"<>' + K_FOP + '"';
  const money = '#,##0', date = 'dd.mm.yyyy';
  return [
    ['Сьогодні', '=TODAY()', date, 'дата, на яку рахує таблиця'],
    ['На картці зараз', '=' + dayAt_('E', 'TODAY()'), money, 'мінус: у кредитному ліміті'],
    ['Кредитний ліміт', '=' + dayAt_('G', 'TODAY()'), money, 'з останньої контрольної точки банку'],
    ['Борг за лімітом зараз', '=' + dayAt_('F', 'TODAY()'), money, ''],
    ['Доступно з лімітом', '=' + dayAt_('H', 'TODAY()'), money, ''],
    ['Доступно моїх сьогодні', '=' + dayAt_('I', 'TODAY()'), money, 'мої гроші періоду (від останньої зарплати) мінус уже витрачене'],
    ['Днів до кінця місяця', '=EOMONTH(TODAY(),0)-TODAY()+1', '0', 'разом із сьогоднішнім'],
    // версія 0.5.21: з планами періоду («мої» на кінець за планом, не більше за «мої» зараз); плани більші за «мої»: 0
    ['Можна на день', '=IF(N({{Доступно моїх сьогодні}})>0,MAX(0,MIN({{Доступно моїх сьогодні}},N({{' + MAIN_PER.tot + '}})))/MAX(1,{{' + MAIN_PER.days + '}}),0)', money,
      '«мої» після планів до кінця періоду ÷ днів до наступної зарплати; 0: плани більші за «мої»'],
    ['Прогноз на кінець місяця (за планом)', '=' + dayAt_('L', 'EOMONTH(TODAY(),0)'), money, 'на картці, якщо все піде за планами журналу'],
    ['Прогноз на кінець наступного місяця (за планом)', '=' + dayAt_('L', 'EOMONTH(TODAY(),1)'), money, 'на картці (лише плани журналу, без щоденних витрат)'],
  ].concat(mainNextRows_(), [
    ['Витрачаєте ≈ на день', "='" + DAYS_SHEET + "'!B3", money, 'середнє за 30 днів (тип «Витрати») без оплат, які вже стоять планами «Регулярних»'],
    ['Як зараз: на картці на кінець місяця', '=' + dayAt_('M', 'EOMONTH(TODAY(),0)'), money, 'план мінус звичний темп витрат'],
    ['Найнижча точка за планом', "='" + DAYS_SHEET + "'!B2", money, 'у вікні «Днів»'],
    ['Дата найнижчої точки', "='" + DAYS_SHEET + "'!C2", date, ''],
    ['Найнижча точка «як зараз»', "='" + DAYS_SHEET + "'!B4", money, ''],
    ['Дата найнижчої «як зараз»', "='" + DAYS_SHEET + "'!C4", date, ''],
    ['Витрати цього місяця: факт', '=SUMIFS(' + J_RANGE(JC.fact) + ',' + J_RANGE(JC.type) + ',"' + T_SPEND + '",' + inMonth + ')', money, 'тип «Витрати», лише ✅ факт'],
    ['Витрати цього місяця: план', '=SUMIFS(' + D_RANGE('F') + ',' + D_RANGE('B') + ',"' + T_SPEND + '")', money, 'сума планів категорій у «Довіднику»'],
    ['Непомітні цього місяця', '=SUMIFS(' + J_RANGE(JC.fact) + ',' + J_RANGE(JC.holeEff) + ',"?*",' + inMonth + ')', money, '«чорні діри»'],
    ['З ліміту цього місяця', '=SUMIFS(' + J_RANGE(JC.fromLimit) + ',' + inMonth + ')', money, 'витрачено понад мої гроші'],
    ['З ліміту без причини (рядків)', '=COUNTIFS(' + J_RANGE(JC.limitWhy) + ',"без причини",' + J_RANGE(JC.fromLimit) + ',">0",' + J_RANGE(JC.state) + ',0,' + inMonth + ')', '0',
      'факти цього місяця (чернеткам причина сама не ставиться); вкажіть причину в колонці H'],
    ['Відкладено на погашення (бюджетний місяць)', '=SUMIFS(' + J_RANGE(JC.fact) + ',' + J_RANGE(JC.mineKind) + ',"' + MINE_SET_ASIDE + '",' + J_RANGE(JC.bmonth) + ',' + m0 + ')', money, ''],
    ['Орієнтир погашення на місяць', '=N(' + SET_REF('goal') + ')', money, '«Налаштування»'],
    ['Чернеток чекають підтвердження', '=IF(N(' + SET_REF('start') + ')>0,COUNTIFS(' + J_RANGE(JC.status) + ',"' + STATUS_DRAFT + '",' + A + ',">="&' + SET_REF('start') + '),COUNTIF(' +
      J_RANGE(JC.status) + ',"' + STATUS_DRAFT + '"))', '0', 'від старту обліку («Налаштування», B4); «🏦 чернетка» не йде в статистику'],
    ['Червоних рядків', '=COUNTIFS(' + J_RANGE(JC.cat) + ',"' + CAT_TRANSFER + '",' + J_RANGE(JC.status) + ',"<>' + STATUS_DRAFT + '")+COUNTIFS(' +
      J_RANGE(JC.sum) + ',"<>",' + J_RANGE(JC.cat) + ',"",' + J_RANGE(JC.status) + ',"<>' + STATUS_DRAFT + '")', '0', 'переказ або без категорії: не в статистиці'],
    ['Невідомих категорій', '=COUNTIF(' + J_RANGE(JC.type) + ',"⚠ невідома категорія")', '0', 'категорії немає в «Довіднику»'],
    ['Планів з минулою датою', '=COUNTIFS(' + J_RANGE(JC.state) + ',1,' + A + ',"<"&TODAY())', '0', 'рахуються сьогоднішнім днем: «☑ план виконано», перенесіть дату або видаліть'],
    ['Остання контрольна точка банку', '=IFERROR(1/(1/MAXIFS(' + CP_RANGE('A') + ',' + CP_RANGE('B') + ',"<>")),"")', date, '«Залишки банку»'],
    ['Межа «близько до ліміту»', '=N(' + SET_REF('margin') + ')', money, 'для тривоги в Telegram'],
  ]).concat(mainGraceRows_(), mainDebtRows_(), mainPeriodRows_(), mainMonthRows_()).map((r, i, all) => {     // період «моїх» (версія 34) і місяць (41) у кінці: інші рядки на своїх місцях
    // {{підпис}} у формулі → клітинка B цього рядка «Головного» (рядки можна переставляти)
    const f = r[1].replace(/\{\{([^}]+)\}\}/g, (x, l) => { const k = all.findIndex(y => y[0] === l); if (k < 0) throw new Error('mainRows_: немає «' + l + '»'); return 'B' + (MAIN_FIRST + k); });
    return [r[0], f, r[2], r[3]];
  });
}

/*
 * «Вільно» наступного місяця (версія 19): від «моїх» бюджетного місяця, не від картки. Дохід, що йде в наступний місяць
 * (факти після дня зарплати й плани), мінус «відкласти на погашення ліміту», мінус плани витрат місяця (регулярні, борги, разові),
 * мінус бюджети категорій («Довідник», F) понад те, що вже заплановано в цих категоріях. Що лишилось, ділимо на дні місяця.
 */
const MAIN_NEXT_FREE = 'Наступний місяць: вільно', MAIN_NEXT_DAY = 'Наступний місяць: вільно на день';
const SPEND_TYPES = [T_SPEND, T_SAVE, T_TAX, T_DEBT, T_CORR_OUT];       // плани, що зменшують «мої» (як T у журналі)
function mainNextRows_() {
  const J = J_RANGE, nm = '(EOMONTH(TODAY(),0)+1)', money = '#,##0', notFop = J(JC.acctKind) + ',"<>' + K_FOP + '"';
  const plan = extra => 'SUMIFS(' + J(JC.plan) + ',' + J(JC.bmonth) + ',' + nm + ',' + notFop + extra + ')';
  return [
    ['Наступний місяць: «мої» вже є', '=SUMIFS(' + J(JC.mineIn) + ',' + J(JC.bmonth) + ',' + nm + ')-SUMIFS(' + J(JC.out) + ',' + J(JC.bmonth) + ',' + nm + ')', money,
      'факти наступного бюджетного місяця (дохід після дня зарплати мінус уже витрачене)'],
    ['Наступний місяць: дохід за планом', '=' + plan(',' + J(JC.mineKind) + ',"' + MINE_IN + '"'), money, 'плани, що наповнюють «мої» (зарплата після дня зарплати йде вже в наступний)'],
    ['Наступний місяць: відкласти на погашення', '=' + plan(',' + J(JC.mineKind) + ',"' + MINE_SET_ASIDE + '"'), money, 'плани «на погашення ліміту»'],
    ['Наступний місяць: плани витрат', '=' + SPEND_TYPES.map(t => plan(',' + J(JC.type) + ',"' + t + '"')).join('+'), money, 'регулярні, борги, разові плани'],
    ['Наступний місяць: бюджети понад плани', '=SUM(' + D_RANGE('V') + ')', money, '«Довідник», F: бюджет категорії мінус те, що в ній уже заплановано'],
    [MAIN_NEXT_FREE, '={{Наступний місяць: «мої» вже є}}+{{Наступний місяць: дохід за планом}}-{{Наступний місяць: відкласти на погашення}}-' +
      '{{Наступний місяць: плани витрат}}-{{Наступний місяць: бюджети понад плани}}', money, '«мої» наступного місяця після планів і бюджетів'],
    [MAIN_NEXT_DAY, '={{' + MAIN_NEXT_FREE + '}}/DAY(EOMONTH(TODAY(),1))', money, ''],
  ];
}

/*
 * Період «моїх» (версія 34): від зарплати до зарплати (10_Journal.gs, periodKeyF_). Поточний (сьогодні), попередній, наступний;
 * «фокус» для шапки: поточний, а якщо він закінчується сьогодні, то наступний. Коли «мої» за планом підуть у мінус (журнал, AK)
 * і касовий розрив за «Днями» (N: доступно з лімітом за планом нижче нуля). Порада, що перенести: пише скрипт (48_Forecast.gs).
 */
const MAIN_PER = { key: 'Період «моїх»: ключ', sal: 'Період «моїх»: від зарплати', start: 'Період «моїх»: з', end: 'Період «моїх»: до', days: 'Днів до кінця періоду',
  tot: 'Період «моїх»: на кінець за планом', prev: 'Попередній період: на кінець', nKey: 'Наступний період: з', nEnd: 'Наступний період: до',
  nTot: 'Наступний період: на кінець за планом', fNext: 'Фокус: наступний період', fEnd: 'Фокус-період: до', fTot: 'Фокус-період: на кінець за планом',
  fDay: 'Фокус-період: вільно на день', cross: 'Вхід у ліміт: дата', crossWhat: 'Вхід у ліміт: категорія', crossSum: 'Вхід у ліміт: сума',
  crossKey: 'Вхід у ліміт: період', crossEnd: 'Вхід у ліміт: до', crossTot: 'Вхід у ліміт: на кінець періоду',
  gapFrom: 'Розрив за планом: з', gapTo: 'Розрив за планом: до', gapMax: 'Розрив за планом: бракує до', gapClose: 'Розрив за планом: закриє надходження',
  advice: 'Порада: що перенести' };
function mainPeriodRows_() {
  const J = J_RANGE, P = MAIN_PER, L = k => '{{' + P[k] + '}}', money = '#,##0', date = 'dd.mm.yyyy';
  const AJ = J(JC.period), AK = J(JC.cross), last = DAYS_FIRST + DAYS_ROWS - 1;
  const Dy = c => "'" + DAYS_SHEET + "'!$" + c + '$' + DAYS_FIRST + ':$' + c + '$' + last, DA = Dy('A'), DN = Dy('N'), DJ = Dy('J');
  const fbEnd = k => 'DATE(YEAR(' + k + '),MONTH(' + k + '),MAX(1,MIN(N(' + SET_REF('bday') + '),DAY(EOMONTH(' + k + ',0)))))-1';
  const payNext = x => 'IF(' + payF_('MINIFS', '>', x) + '>0,' + payF_('MINIFS', '>', x) + '-1,"")', on = 'N(' + SET_REF('bmin') + ')>0';
  // версія 37: поточний період від зарплати, що справді прийшла; наступна зарплата: найближча після нього, і план теж (не прийшла сьогодні: період ще триває)
  const nx = payF_('MINIFS', '>', 'IF(' + L('sal') + '=1,' + L('key') + ',TODAY()-1)');
  const at = c => 'INDEX(' + J(c) + ',MATCH(' + L('cross') + ',' + AK + ',0))', prevK = 'MAXIFS(' + AJ + ',' + AJ + ',"<"&' + L('key') + ')';
  const nxK = k => 'MINIFS(' + AJ + ',' + AJ + ',">"&' + k + ')';
  return [
    [P.key, '=' + periodKeyF_('TODAY()', budgetMonthF_('TODAY()'), PAY_ACTUAL), date, 'дата зарплати, з якої почався період (лише та, що справді прийшла; без зарплат на «Регулярних»: бюджетний місяць)'],
    [P.sal, '=IF(AND(' + on + ',' + payF_('MAXIFS', '<=', 'TODAY()', PAY_ACTUAL) + '>0),1,0)', '0', '1: період від зарплати, 0: бюджетний місяць (чи зарплати ще не було)'],
    [P.start, '=IF(' + L('sal') + '=1,' + L('key') + ',"")', date, 'з якої зарплати'],
    [P.end, '=IF(' + on + ',IF(' + nx + '>0,MAX(TODAY(),' + nx + '-1),""),' + fbEnd(L('key')) + ')', date,
      'день перед наступною зарплатою; вона за планом сьогодні чи раніше, але ще не прийшла: сьогодні (порожньо: її немає в планах)'],
    [P.days, '=IF(' + L('end') + '="",{{Днів до кінця місяця}},' + L('end') + '-TODAY()+1)', '0', 'разом із сьогоднішнім'],
    [P.tot, '=' + periodTotF_(L('key')), money, '«мої» після всіх планів цього періоду'],
    [P.prev, '=IF(' + prevK + '>0,' + periodTotF_(prevK) + ',"")', money, 'з яким мінусом чи плюсом закрито попередній період (мінус: з ліміту)'],
    [P.nKey, '=IF(' + on + ',IF(' + nx + '>0,' + nx + ',""),EDATE(' + L('key') + ',1))', date, 'наступна зарплата (за планом чи вже з банку)'],
    [P.nEnd, '=IF(' + L('nKey') + '="","",IF(' + on + ',' + payNext(L('nKey')) + ',' + fbEnd(L('nKey')) + '))', date, ''],
    [P.nTot, '=IF(' + L('nKey') + '="","",' + periodTotF_(L('nKey')) + ')', money, '«мої» наступного періоду після всіх його планів'],
    [P.fNext, '=IF(AND(' + L('end') + '<>"",N(' + L('end') + ')<=TODAY(),' + L('nKey') + '<>""),1,0)', '0', 'поточний період закінчується сьогодні: шапка показує наступний'],
    [P.fEnd, '=IF(' + L('fNext') + '=1,' + L('nEnd') + ',' + L('end') + ')', date, ''],
    [P.fTot, '=IF(' + L('fNext') + '=1,' + L('nTot') + ',' + L('tot') + ')', money, ''],
    [P.fDay, '=IF(N(' + L('fTot') + ')<=0,0,IF(' + L('fEnd') + '="",0,' + L('fTot') + '/MAX(1,' + L('fEnd') + '-IF(' + L('fNext') + '=1,' + L('nKey') + ',TODAY())+1)))', money,
      '«мої» на кінець ÷ днів до кінця періоду'],
    [P.cross, '=IF(MINIFS(' + AK + ',' + AK + ',">="&TODAY())>0,MINIFS(' + AK + ',' + AK + ',">="&TODAY()),"")', date, 'коли за планом «мої» підуть з плюса в мінус'],
    [P.crossWhat, '=IF(' + L('cross') + '="","",' + at(JC.cat) + '&"")', '', ''],
    [P.crossSum, '=IF(' + L('cross') + '="","",N(' + at(JC.sum) + '))', money, ''],
    [P.crossKey, '=IF(' + L('cross') + '="","",' + at(JC.period) + ')', date, ''],
    [P.crossEnd, '=IF(' + L('cross') + '="","",IF(' + on + ',IF(' + nxK(L('crossKey')) + '>0,' + nxK(L('crossKey')) + '-1,""),' + fbEnd(L('crossKey')) + '))', date,
      'кінець того періоду'],
    [P.crossTot, '=IF(' + L('cross') + '="","",' + periodTotF_(L('crossKey')) + ')', money, '«мої» на кінець того періоду (мінус: з ліміту)'],
    [P.gapFrom, '=IF(MINIFS(' + DA + ',' + DN + ',"<0",' + DA + ',">="&TODAY())>0,MINIFS(' + DA + ',' + DN + ',"<0",' + DA + ',">="&TODAY()),"")', date,
      'перший день, коли бракує навіть з лімітом («Дні», N)'],
    [P.gapTo, '=IF(' + L('gapFrom') + '="","",IF(MINIFS(' + DA + ',' + DN + ',">=0",' + DA + ',">"&' + L('gapFrom') + ')>0,MINIFS(' + DA + ',' + DN + ',">=0",' + DA + ',">"&' +
      L('gapFrom') + ')-1,MAX(' + DA + ')))', date, ''],
    [P.gapMax, '=IF(' + L('gapFrom') + '="","",-MINIFS(' + DN + ',' + DA + ',">="&' + L('gapFrom') + ',' + DA + ',"<="&' + L('gapTo') + '))', money, ''],
    [P.gapClose, '=IF(' + L('gapFrom') + '="","",IF(' + L('gapTo') + '>=MAX(' + DA + '),"",IF(N(IFERROR(INDEX(' + DJ + ',MATCH(' + L('gapTo') + '+1,' + DA + ',0)),0))>0,' +
      L('gapTo') + '+1,"")))', date, ''],
    [P.advice, '=IFERROR(\'' + REG_SHEET + '\'!$' + REG_ADV.key + '$' + REG_ADV_ROW + '&"","")', '', 'пише скрипт: що з гнучких планів перенести на наступну зарплату'],
  ];
}

/*
 * Місяць «моїх» (версія 41, шапка журналу G1:H1): загальна картина місяця, хоч зарплат у ньому дві чи щотижня. Усі надходження в «мої»
 * мінус усі витрати з «моїх» плюс плани, без обнулення між зарплатами: мінус першої половини місяця й плюс другої разом.
 * З версії 45 (0.5.21) календарний місяць за датою операції (01…31), а не бюджетний (від зарплати до зарплати): шапка «Грудень» рахує грудень.
 * Вільно на день: до кінця місяця.
 */
const MAIN_MON = { key: 'Місяць «моїх»: ключ', tot: 'Місяць «моїх»: на кінець за планом', day: 'Місяць «моїх»: вільно на день' };
function mainMonthRows_() {
  const J = J_RANGE, k = '{{' + MAIN_MON.key + '}}', w = J(JC.date) + ',">="&' + k + ',' + J(JC.date) + ',"<="&EOMONTH(' + k + ',0)';
  const sum = c => 'SUMIFS(' + J(c) + ',' + w + ')';
  return [
    [MAIN_MON.key, '=EOMONTH(TODAY(),-1)+1', 'dd.mm.yyyy', 'цей календарний місяць (перше число)'],
    // версія 0.5.28 (B-38): і плани з минулою датою з попередніх місяців: вони рахуються сьогоднішнім днем (AI не нуль лише в планів)
    [MAIN_MON.tot, '=' + sum(JC.mineIn) + '-' + sum(JC.out) + '+SUMIFS(' + J(JC.planMine) + ',' + J(JC.date) + ',"<="&EOMONTH(' + k + ',0))', '#,##0',
      '«мої» календарного місяця за датою операції після всіх планів: усі надходження в «мої» мінус усе витрачене й заплановане (і плани з минулою датою)'],
    [MAIN_MON.day, '=IF(N({{' + MAIN_MON.tot + '}})<=0,0,{{' + MAIN_MON.tot + '}}/MAX(1,EOMONTH(' + k + ',0)-TODAY()+1))', '#,##0', 'на кінець ÷ днів до кінця місяця'],
  ];
}

/** «Довідник», V: бюджет категорії (тип «Витрати», F) на наступний місяць понад заплановане й уже витрачене в ній. */
function dictNextHelper_(ss) {
  const d = ss.getSheetByName(DICT_SHEET);
  if (!d) return false;
  ensureSize_(d, D_LAST, colNum_('V'));
  const J = J_RANGE, nm = '(EOMONTH(TODAY(),0)+1)', rows = [];
  for (let r = D_FIRST; r <= D_LAST; r++) {
    const base = J(JC.cat) + ',$A' + r + ',' + J(JC.bmonth) + ',' + nm + ',' + J(JC.acctKind) + ',"<>' + K_FOP + '"';
    rows.push(['=IF(AND($A' + r + '<>"",$B' + r + '="' + T_SPEND + '",N($F' + r + ')>0),MAX(0,N($F' + r + ')-SUMIFS(' + J(JC.plan) + ',' + base + ')-SUMIFS(' + J(JC.out) + ',' + base + ')),0)']);
  }
  d.getRange('V4').setValue('Наступний місяць: бюджет понад плани').setFontColor('#9aa0a6');
  setF_(d.getRange(D_FIRST, colNum_('V'), rows.length, 1), rows);
  d.hideColumns(colNum_('M'), colNum_('V') - colNum_('M') + 1);
  return true;
}

/*
 * Грейс-період Mono (модуль «💳 Кредитний ліміт і грейс»): борг, що виник у місяці, без відсотків до кінця НАСТУПНОГО місяця,
 * якщо його погасити до цього строку. «Внести»: борг на кінець минулого місяця мінус те, що вже надійшло на картку цього місяця;
 * якщо минулий місяць закрито, то борг на кінець цього місяця (як зараз), до кінця наступного.
 * Переказами: «внести» мінус надходження за планом до строку; комісія = переказами × ставка («Налаштування», B10).
 */
const MAIN_GRACE = ['Грейс: ставка комісії за переказ з ліміту', 'Грейс: борг на кінець минулого місяця', 'Грейс: уже надійшло на картку цього місяця',
  'Грейс: лишилось внести до кінця місяця', 'Грейс: борг на кінець місяця (як зараз)', 'Грейс: строк', 'Грейс: внести до строку',
  'Грейс: надійде за планом до строку', 'Грейс: переказами (оцінка)', 'Грейс: комісія (оцінка)', 'Грейс: комісія, якщо все переказами'];
/** Рядки «Головного», які ховає вимкнений модуль «💳 Кредитний ліміт і грейс». */
const MAIN_CREDIT = ['Кредитний ліміт', 'Борг за лімітом зараз', 'Доступно з лімітом', 'З ліміту цього місяця', 'З ліміту без причини (рядків)',
  'Відкладено на погашення (бюджетний місяць)', 'Орієнтир погашення на місяць'].concat(MAIN_GRACE);
const MAIN_DEBTS = ['Борги: я винен (залишок)', 'Борги: мені винні (залишок)'];

function mainGraceRows_() {
  const A = J_RANGE(JC.date), L = J_RANGE(JC.signed), m0 = '(EOMONTH(TODAY(),-1)+1)', money = '#,##0', g = MAIN_GRACE;
  const planIn = 'SUMIFS(' + J_RANGE(JC.plan) + ',' + J_RANGE(JC.type) + ',"' + T_IN + '",' + J_RANGE(JC.acctKind) + ',"' + K_MAIN + '",' + A + ',">"&IF({{' + g[3] +
    '}}>0,TODAY(),EOMONTH(TODAY(),0)),' + A + ',"<="&{{' + g[5] + '}})';
  return [
    [g[0], '=N(' + SET_REF('rate') + ')', '0.0%', '«Налаштування», B10: ставка вашої картки'],
    [g[1], '=MAX(0,N(' + dayAt_('F', 'EOMONTH(TODAY(),-1)') + '))', money, 'без відсотків, якщо погасити до кінця цього місяця'],
    [g[2], '=SUMIFS(' + L + ',' + A + ',">="&' + m0 + ',' + A + ',"<="&TODAY(),' + L + ',">0")', money, 'факти на основну картку'],
    [g[3], '=MAX(0,{{' + g[1] + '}}-{{' + g[2] + '}})', money, ''],
    [g[4], '=MAX(0,-N(' + dayAt_('M', 'EOMONTH(TODAY(),0)') + '))', money, 'строк для нього: кінець наступного місяця'],
    [g[5], '=IF({{' + g[3] + '}}>0,EOMONTH(TODAY(),0),EOMONTH(TODAY(),1))', 'dd.mm.yyyy', 'найближчий'],
    [g[6], '=IF({{' + g[3] + '}}>0,{{' + g[3] + '}},{{' + g[4] + '}})', money, 'щоб не платити відсотки за користування лімітом'],
    [g[7], '=' + planIn, money, 'плани «Надходження» на основну картку'],
    [g[8], '=MAX(0,{{' + g[6] + '}}-{{' + g[7] + '}})', money, 'що не покриють планові надходження'],
    [g[9], '=ROUND({{' + g[8] + '}}*{{' + g[0] + '}},0)', money, ''],
    [g[10], '=ROUND({{' + g[6] + '}}*{{' + g[0] + '}},0)', money, ''],
  ];
}

/** Залишки боргів з «Регулярних» (колонка R «Лишилось»; версія 30, до того з аркуша «Борги»). */
function mainDebtRows_() {
  const R = c => "'" + REG_SHEET + "'!$" + c + '$' + REG_FIRST + ':$' + c + '$' + REG_LAST, lent = 'SUMIFS(' + R(RC.left) + ',' + R(RC.kind) + ',"' + RK.lent + '")';
  return [
    [MAIN_DEBTS[0], '=SUM(' + R(RC.left) + ')-' + lent, '#,##0', '«' + REG_SHEET + '», колонка ' + RC.left + ': скільки ще віддати'],
    [MAIN_DEBTS[1], '=' + lent, '#,##0', '«' + REG_SHEET + '», колонка ' + RC.left + ' (' + RK.lent + '): скільки ще мають повернути'],
  ];
}

/** Рядки боргів на «Головному» знову з «Регулярних» (крок 30): за підписом, решту рядків не чіпає. → скільки */
function mainDebtsFix_(ss) {
  const sh = ss.getSheetByName(MAIN_SHEET);
  if (!sh) return 0;
  const v = sh.getRange(1, 1, Math.min(Math.max(sh.getLastRow(), 1), 120), 1).getValues();
  let k = 0;
  mainDebtRows_().forEach(x => {
    const i = v.findIndex(r => String(r[0]) === x[0]);
    if (i < 0) return;
    setF_(sh.getRange(i + 1, 2), [[x[1]]]);
    sh.getRange(i + 1, 3).setValue(x[3]);
    k++;
  });
  return k;
}

function buildMain_(ss) {
  dictNextHelper_(ss);
  const sh = sheetOf_(ss, MAIN_SHEET), rows = mainRows_();
  sh.getRange(1, 1).setValue('🧭 Головне').setFontWeight('bold').setFontSize(14);
  sh.getRange(2, 1).setValue('Головні цифри на сьогодні (службовий аркуш: їх читають Telegram і шапка журналу). Графіки: «' + DASH_SHEET + '» і «' + MOB_SHEET + '».').setFontColor('#5f6368');
  sh.getRange(MAIN_FIRST - 1, 1, 1, 3).setValues([['Показник', 'Значення', 'Що це']]).setFontWeight('bold');
  sh.getRange(MAIN_FIRST, 1, rows.length, 1).setValues(rows.map(r => [r[0]]));
  setF_(sh.getRange(MAIN_FIRST, 2, rows.length, 1), rows.map(r => [r[1]]));
  sh.getRange(MAIN_FIRST, 3, rows.length, 1).setValues(rows.map(r => [r[3]])).setFontColor('#5f6368');
  rows.forEach((r, i) => sh.getRange(MAIN_FIRST + i, 2).setNumberFormat(r[2]));
  // витрати по місяцях: рік з «Місяців»
  const spend = monthsSummaryRow_(T_SPEND), t0 = MAIN_TABLE_COL, head = MAIN_FIRST - 1;
  sh.getRange(head, t0, 1, 3).setValues([['Місяць', 'Витрати: план', 'Витрати: факт']]).setFontWeight('bold');
  const tbl = [];
  for (let k = 1; k <= 12; k++) {
    const c = mCols_(k), M = "'" + MONTHS_SHEET + "'!";
    tbl.push(['=DATE(' + M + '$B$2,' + k + ',1)', '=N(' + M + colStr_(c.plan) + spend + ')', '=N(' + M + colStr_(c.fact) + spend + ')']);
  }
  setF_(sh.getRange(head + 1, t0, 12, 3), tbl);
  sh.getRange(head + 1, t0, 12, 1).setNumberFormat('mmm yyyy');
  sh.getRange(head + 1, t0 + 1, 12, 2).setNumberFormat('#,##0');
  dashRemoveOurs_(sh, CH_OLD_TITLES);                              // графіки версії 8 переїхали на «Charts»
  journalHeader_(ss);
  sh.setFrozenRows(MAIN_FIRST - 1);
  return sh;
}

