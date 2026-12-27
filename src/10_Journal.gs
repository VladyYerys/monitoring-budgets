/** 10_Journal.gs: Аркуш «Журнал»: заголовки, списки, формули службових колонок, кольори, читання рядків. */

/*
 * Людина вводить A…H: дата, сума (додатна; повернення за покупку: мінус у категорії покупки), категорія, коментар, статус,
 * непомітна (вручну), хто, причина з ліміту. Мінус у витратах зменшує витрати категорії й повертає гроші в «мої» (колонка T, версія 16).
 * Формули: I «Тип» (з довідника), J «Мої після операції»; службові L…X приховані.
 * Логіка «моїх грошей» та сама, що в особистій таблиці: гроші місяця = мої надходження бюджетного місяця
 * (від зарплати до зарплати: дохід з дня зарплати B5 іде в наступний місяць) мінус відкладене на погашення ліміту; списання спершу з «моїх»,
 * що не вмістилось: «з ліміту» (з причиною).
 * Y…AE (приховані) пише скрипт: що прийшло з банку і черговість запису.
 * Порядок рядків (13_Order.gs): майбутнє зверху, жовтий рядок-лінія, порожні рядки для вводу, минуле від нового до старого.
 */

const J_SUM_HINT = 'сума (додатна; повернення за покупку: з мінусом, у категорії покупки)';

const J_HEADERS = {
  A: 'Дата', B: 'Сума, ₴', C: 'Категорія', D: 'Коментар', E: 'Статус', F: 'Непомітна (вручну)', G: 'Хто', H: 'Причина (якщо з ліміту)',
  I: 'Тип', J: 'Мої після операції', K: 'Прогноз (для планів)',
  L: 'Сума зі знаком (службовий)', M: 'Стан: 0 факт, 1 план, 2 чернетка чи переказ (службовий)', N: 'Сума план (службовий)',
  O: 'Сума факт (службовий)', P: 'Непомітна (службовий)', Q: 'Бюджетний місяць (службовий)', R: 'Мої гроші: вид (службовий)',
  S: 'Мої: внесок (службовий)', T: 'Списання (службовий)', U: 'Мої після операції (службовий)', V: 'З моїх (службовий)',
  W: 'З ліміту (службовий)', X: 'Причина ліміту (службовий)',
  Y: 'Банк: номер операції', Z: 'Банк: опис', AA: 'Банк: сума зі знаком', AB: 'Банк: MCC', AC: 'Банк: час', AD: 'Банк: залишок після операції',
  AE: 'Черговість запису (службовий)', AF: 'Рахунок (порожньо: основна картка)', AG: 'Вид рахунку (службовий)', AH: 'Сума зі знаком, будь-який рахунок (службовий)',
  AI: 'План: зміна «моїх» (службовий)', AJ: 'Період «моїх»: з якої зарплати (службовий)', AK: '«Мої» тут ідуть у мінус: дата (службовий)',
};

/**
 * Формули журналу на місці (версія 0.5.11). Колонку, де хоч одна клітинка без формули (скажімо, рядки стерли разом з
 * формулами після попередження Google), пише знову цілком. Дані A…H і Y…AF не чіпає. Раз на день і в кроці 26. → [колонки]
 */
function journalFormulasFix_(ss) {
  const sh = ss.getSheetByName(JOURNAL);
  if (!sh) return [];
  const fs = journalFormulas_(), n = J_LAST - J_FIRST + 1, c0 = colNum_('I'), c1 = colNum_(J_SERVICE_LAST);
  ensureSize_(sh, J_LAST, c1);
  const cur = sh.getRange(J_FIRST, c0, n, c1 - c0 + 1).getFormulas(), out = [];
  Object.keys(fs).forEach(c => {
    const k = colNum_(c) - c0;
    if (k < 0 || cur.every(row => row[k])) return;
    const rows = [];
    for (let r = J_FIRST; r <= J_LAST; r++) rows.push([rowF_(fs[c], r)]);
    setF_(sh.getRange(J_FIRST, colNum_(c), n, 1), rows);
    out.push(c);
  });
  return out;
}

/** Раз на день з mbsTick. */
function journalFixIfDue_(ss) {
  const dp = PropertiesService.getDocumentProperties(), today = todayKey_(ss);
  if (dp.getProperty('jfix_day') === today) return null;
  dp.setProperty('jfix_day', today);
  return journalFormulasFix_(ss);
}

/**
 * Бюджетний місяць: від зарплати до зарплати (версія 30; до того з 0.5.12 так само, але день питали). День зарплати («Налаштування» B5)
 * скрипт бере з «Регулярних» (найбільше щомісячне надходження «мої»), D5: від якої суми надходження вважається зарплатою (половина її).
 * Дата зарплати місяця дати x: перше надходження «мої» (факт, чернетка чи план) від дня зарплати до кінця місяця; з D5 ще й на 5 днів
 * раніше (зарплата прийшла раніше, скажімо, у п'ятницю перед вихідними) і лише від суми D5. День понад кінець місяця: останній день.
 */
function salaryF_(x) {
  const A = J_RANGE(JC.date), min = 'N(' + SET_REF('bmin') + ')', m = 'DATE(YEAR(' + x + '),MONTH(' + x + '),1)';
  const day = 'DATE(YEAR(' + x + '),MONTH(' + x + '),MIN(N(' + SET_REF('bday') + '),DAY(EOMONTH(' + x + ',0))))';
  return 'MINIFS(' + A + ',' + J_RANGE(JC.mineKind) + ',"' + MINE_IN + '",' + A + ',">="&MAX(' + m + ',' + day + '-IF(' + min + '>0,' + REG_EARLY + ',0)),' + A +
    ',"<="&EOMONTH(' + x + ',0),' + J_RANGE(JC.sum) + ',">="&' + min + ')';
}
const REG_EARLY = 5;
/** Підказка плану (версія 0.5.15): пишеться в службову «Опис банку» (Z) рядка плану, «Прогноз» (K) показує її після 💡. */
const PLAN_HINT = 'схоже, вже сплачено: ';                                                  // зарплата на стільки днів раніше теж починає новий бюджетний місяць
/** Версія 0.5.21 (B-16): ви змінили суму чи дату синього плану: підказка в Z (і «Прогнозі», K), що в «Регулярних» інакше. */
const PLAN_OWN = '✎ ';
/** Версія 0.5.28 (B-38): частину плану вже сплачено платежами його категорії: «◔ сплачено 1 200 ₴ з 3 000 ₴ (4 платежі)» у Z рядка плану. */
const PLAN_PART = '◔ ';

/** Бюджетний місяць витрати на дату x: з дня, коли прийшла зарплата місяця, уже наступний. x: клітинка дати («A{r}», «$A5»). */
function budgetMonthF_(x) {
  const m = 'DATE(YEAR(' + x + '),MONTH(' + x + '),1)', sw = salaryF_(x);
  return 'IF(AND(' + sw + '>0,' + x + '>=' + sw + '),EDATE(' + m + ',1),' + m + ')';
}

/** Бюджетний місяць надходження «мої» чи відкладення на дату x: з дня зарплати (B5) або з дня, коли зарплата прийшла раніше, уже наступний. */
function incomeMonthF_(x) {
  const m = 'DATE(YEAR(' + x + '),MONTH(' + x + '),1)', sw = salaryF_(x);
  return 'IF(OR(DAY(' + x + ')>=MIN(N(' + SET_REF('bday') + '),DAY(EOMONTH(' + x + ',0))),AND(' + sw + '>0,' + x + '>=' + sw + ')),EDATE(' + m + ',1),' + m + ')';
}

/*
 * Період «моїх» (версія 34): від кожної зарплати до наступної (дві зарплати на місяць: два періоди). Зарплата: надходження «мої»
 * від суми «Налаштувань» D5 (половина зарплати з «Регулярних»), категорії E5 (порожньо: будь-якої), не на рахунку ФОП. Мінус старого
 * періоду лишається в ньому («з ліміту»), новий починається із зарплати. Зарплати на «Регулярних» немає (D5 порожньо): період =
 * бюджетний місяць (Q), як до версії 34. Статистика («Місяці», Charts, бюджети) і далі помісячна (Q).
 * Версія 37: факти й чернетки (і «мої зараз») відкриває лише зарплата, що справді прийшла (факт чи чернетка з банку); план зарплати
 * відкриває період тільки для планів (прогноз). Інакше план зарплати на сьогодні обнуляв «мої», хоч грошей ще немає.
 */
const PAY_ACTUAL = '"<>1"', PAY_ANY = '"<>9"';
const J_DONE_M = 3;                                                  // M виконаного плану (версія 39) і «⏳ чекаємо» (0.9.0): у цифри не йде, зарплатою, що відкриває період, не буває            // критерій M: лише справжні зарплати / і плани теж
/** agg (MAXIFS / MINIFS) дат зарплат: op ('<=', '>' …) відносно x (вираз дати); m: критерій стану M (PAY_ACTUAL, PAY_ANY чи вираз). */
function payF_(agg, op, x, m) {
  const R = J_RANGE, min = 'N(' + SET_REF('bmin') + ')', cat = SET_REF('bcat');
  return agg + '(' + R(JC.date) + ',' + R(JC.mineKind) + ',"' + MINE_IN + '",' + R(JC.sum) + ',">="&' + min + ',' + R(JC.date) + ',"' + op + '"&' + x + ',' +
    R(JC.acctKind) + ',"<>' + K_FOP + '",' + R(JC.cat) + ',IF(' + cat + '="","*",' + cat + '),' + R(JC.state) + ',"<>' + J_DONE_M + '",' + R(JC.state) + ',' + (m || PAY_ANY) + ')';
}
/** Ключ періоду «моїх» на дату x: дата зарплати, з якої він почався; без зарплат: q (бюджетний місяць). m: як у payF_. */
function periodKeyF_(x, q, m) {
  const pay = payF_('MAXIFS', '<=', x, m);
  return 'IF(N(' + SET_REF('bmin') + ')>0,IF(' + pay + '>0,' + pay + ',' + q + '),' + q + ')';
}
/** «Мої» на кінець періоду k за планом: факти (S − T) і плани (AI) з цим ключем. */
function periodTotF_(k) {
  const R = J_RANGE;
  return 'SUMIFS(' + R(JC.mineIn) + ',' + R(JC.period) + ',' + k + ')-SUMIFS(' + R(JC.out) + ',' + R(JC.period) + ',' + k + ')+SUMIFS(' + R(JC.planMine) + ',' +
    R(JC.period) + ',' + k + ')';
}
/** Число зі знаком текстом: «+1 200», «−20 253». */
function signedF_(x) { return 'IF(' + x + '<0,"−"&TEXT(-(' + x + '),"#,##0"),"+"&TEXT(' + x + ',"#,##0"))'; }

/** Колонка K «Прогноз (для планів)»: видима, ширша, дрібніший шрифт (рядки 1…3 над нею: прогноз періоду); легенда в примітці. */
const K_NOTE = '▶ новий період «моїх»: з цієї зарплати до наступної; поруч, з яким мінусом чи плюсом закрито попередній. ' +
  '▲ з ліміту: витрата понад «мої» цього періоду («мої» скінчились: саме тут вони йдуть у мінус). ' +
  '⚠ на картці з лімітом лишиться мало (менше межі «Налаштувань» B8). ⛔ розрив: платіж не пройде, бракує навіть з лімітом; ' +
  'пишеться раз на день, з тим, до якого дня й що закриє. «кінець періоду»: «мої» на останньому плані перед наступною зарплатою. ' +
  '↔ можна перенести на наступну зарплату (позначка «↔ Можна переносити» на «Регулярних»). 💡 схоже, план уже сплачено: оберіть операції категорію плану. ' +
  '✎ ви змінили суму чи дату синього плану: лише цього місяця, на «Регулярних» інакше (змініть там, щоб діяло щомісяця). ' +
  '⏰ план з минулою датою: рахується сьогоднішнім днем (у «моїх» цього періоду й у прогнозі) і стоїть угорі, доки не прийде оплата; сплатили: ' +
  '«☑ план виконано», ще ні: змініть дату на майбутню, не треба: видаліть рядок. ◔ частину плану вже сплачено платежами його категорії: лишився залишок. ' +
  '⏳ гроші, які ще не прийшли («' + STATUS_WAIT + '»): стоять з датою, але в «мої», «можна на день» і прогноз не йдуть. Певні, що прийдуть: статус «' + STATUS_PLAN + '».';
function journalForecastLook_(sh) {
  sh.getRange(J_HEAD, colNum_(JC.forecast)).setValue(J_HEADERS.K).setNote(K_NOTE);
  sh.getRange(J_FIRST, colNum_(JC.forecast), J_LAST - J_FIRST + 1, 1).setFontSize(10).setWrap(false);
  try { if (sh.getColumnWidth(colNum_(JC.forecast)) < 240) sh.setColumnWidth(colNum_(JC.forecast), 260); } catch (e) { /* ширина не критична */ }
}

/** Формули рядка {r} (порядок не важливий: Таблиці рахують залежності самі). */
function journalFormulas_() {
  const dict = (c) => D_RANGE(c);
  const start = 'DATE(YEAR(' + SET_REF('start') + '),MONTH(' + SET_REF('start') + '),1)';
  const inList = (cell, list) => 'OR(' + list.map(t => cell + '="' + t + '"').join(',') + ')';
  const unknown = 'OR(C{r}="",C{r}="' + CAT_TRANSFER + '")';                // ще не розібрано: без категорії чи червоний «↔ переказ»
  const R = c => '$' + c + '$' + J_FIRST + ':$' + c + '$' + J_LAST;
  // картка з лімітом на кінець дня плану за прогнозом «Днів» (L прогноз за планом + G ліміт); дня немає в «Днях»: ""
  const D = c => "'" + DAYS_SHEET + "'!$" + c + '$' + DAYS_FIRST + ':$' + c + '$' + (DAYS_FIRST + DAYS_ROWS - 1);
  // «Прогноз» (версія 34): ▶ новий період на рядку зарплати; ⛔ і ⚠ раз на день (останній план дня; текст рахують «Дні», P: до якого дня
  // розрив і що його закриє); решта планів дня: своя частка «з ліміту»; «кінець періоду» на останньому плані перед зарплатою; ↔ порада
  const min = 'N(' + SET_REF('bmin') + ')', over = 'IF(' + SET_REF('card') + '="' + CARD_DEBIT + '"," понад «мої»"," з ліміту")';
  const nextK = 'MINIFS(' + R('AJ') + ',' + R('AJ') + ',">"&AJ{r})', prevK = 'MAXIFS(' + R('AJ') + ',' + R('AJ') + ',"<"&AJ{r})';
  const tot = k => 'SUMIFS(' + R('S') + ',' + R('AJ') + ',' + k + ')-SUMIFS(' + R('T') + ',' + R('AJ') + ',' + k + ')+SUMIFS(' + R('AI') + ',' + R('AJ') + ',' + k + ')';
  const open = 'AND(' + min + '>0,AJ{r}=A{r},R{r}="' + MINE_IN + '",N(B{r})>=' + min + ',AG{r}<>"' + K_FOP + '",OR(' + SET_REF('bcat') + '="",C{r}=' + SET_REF('bcat') + '))';
  const openText = '"' + K_NEW + ' новий період"&IF(' + nextK + '>0," до "&TEXT(' + nextK + '-1,"dd.mm"),"")&IF(AND(' + prevK + '>0,' + tot(prevK) + '<>0)," · попередній "&TEXT(' + tot(prevK) +
    ',"+#,##0;""−""#,##0")&IF(' + tot(prevK) + '<0,' + over + ',""),"")';
  const lastDay = 'COUNTIFS($A{r}:$A$' + J_LAST + ',A{r},$M{r}:$M$' + J_LAST + ',1)=1';
  const dayTxt = 'IFERROR(INDEX(' + D('P') + ',MATCH(A{r},' + D('A') + ',0))&"","")';
  const lim = 'IF(N(J{r})<0,IF(N(J{r})-N(AI{r})>=0,"' + K_LIMIT + ' «мої» скінчились:","' + K_LIMIT + '")&' + over + '&" "&TEXT(MIN(N{r},-N(J{r})),"#,##0")&" ₴","")';
  const main = 'IF(' + open + ',' + openText + ',IF(AND(N(AI{r})<0,R{r}<>"' + MINE_SET_ASIDE + '"),IF(AND(' + lastDay + ',' + dayTxt + '<>""),' + dayTxt + ',' + lim + '),""))';
  const end = 'IF(AND(M{r}=1,AJ{r}<>"",ISNUMBER(J{r})),IF(AND(' + lastDay + ',COUNTIFS(' + R('AJ') + ',AJ{r},' + R('M') + ',1,' + R('A') + ',">"&A{r})=0,' + nextK +
    '>0),"кінець періоду "&TEXT(J{r},"+#,##0;""−""#,##0"),""),"")';
  // Е: «схоже, вже сплачено» (planHintsSync_); версія 0.5.21 (B-16): «✎ ваша сума на цей місяць …»
  // версія 0.5.28 (B-38): «◔ сплачено … з …» (частину плану сплачено платежами категорії); ⏰: план з минулою датою рахується сьогоднішнім днем
  const hint = 'IF(M{r}=1,IF(LEFT(Z{r},5)="' + PLAN_HINT.slice(0, 5) + '","💡 "&Z{r},IF(OR(LEFT(Z{r},1)="' + PLAN_OWN.trim() + '",LEFT(Z{r},1)="' + PLAN_PART.trim() + '"),Z{r},"")),"")';
  const overdue = 'AND(M{r}=1,A{r}<TODAY())';
  const late = 'IF(' + overdue + ',"' + K_LATE + ' з "&TEXT(A{r},"dd.mm")&", рахується сьогодні","")';
  // період прострочених планів: нинішній («Головне»), а не той, що вже закрився; зарплата за планом, яка ще не прийшла, і далі відкриває свій період
  const curPeriod = 'INDEX(\'' + MAIN_SHEET + '\'!$B$1:$B$150,MATCH("' + MAIN_PER.key + '",\'' + MAIN_SHEET + '\'!$A$1:$A$150,0))';
  const adv = 'IF(M{r}=1,IFERROR(VLOOKUP(D{r},\'' + REG_SHEET + '\'!$' + REG_ADV.key + '$' + REG_FIRST + ':$' + REG_ADV.to + '$' + REG_LAST + ',2,FALSE),""),"")';
  return {
    I: '=IF(C{r}="","",IF(C{r}="' + CAT_TRANSFER + '","↔ уточніть",IFERROR(VLOOKUP(C{r},\'' + DICT_SHEET + '\'!$A$' + D_FIRST + ':$B$' + D_LAST + ',2,FALSE),"⚠ невідома категорія")))',
    // «до старту»: рядок раніше «Старту обліку» з «Налаштувань» (у «мої» не йде), щоб не дивуватись порожнечі (версія 0.5.12)
    // план (версія 0.5.13): «мої» після нього за прогнозом: усі факти цього бюджетного місяця + плани до нього (плани вгорі від ранніх до пізніх)
    // з версії 34 «мої» рахуються в періоді від зарплати (AJ), не в бюджетному місяці (Q)
    J: '=IF(M{r}=' + J_DONE_M + ',"",IF(AND(M{r}=2,Y{r}=""),"",IF(M{r}=1,IF(AJ{r}="","",SUMIFS(' + R('S') + ',' + R('AJ') + ',AJ{r})-SUMIFS(' + R('T') + ',' + R('AJ') + ',AJ{r})+SUMIFS(' + R('AI') + ',' +
      R('AJ') + ',AJ{r},' + R('A') + ',"<"&A{r})+SUMIFS($AI$' + J_FIRST + ':$AI{r},$AJ$' + J_FIRST + ':$AJ{r},AJ{r},$A$' + J_FIRST + ':$A{r},A{r})),' +
      'IF(U{r}<>"",U{r},IF(AND(Q{r}<>"",N(Q{r})<' + start + '),"' + J_BEFORE + '","")))))',
    // ⛔ касовий розрив (картка з лімітом на кінець дня за прогнозом «Днів» нижче нуля), ⚠ нижче межі B8, ▲ понад «мої»; частини через « · »
    K: '=IF(E{r}="' + STATUS_WAIT + '",IF(N(A{r})<TODAY(),"' + K_LATE + ' чекали "&TEXT(A{r},"dd.mm")&": нова дата?","⏳ ще не прийшли: у прогноз не йдуть"),IF(OR(M{r}=' + J_DONE_M + ',J{r}="' + J_BEFORE + '"),"",TEXTJOIN(" · ",TRUE,' + late + ',' + main + ',' + end + ',' + adv + ',' + hint + ')))',
    // план: як змінить «мої» (+ надходження, - відкладення й витрати з моїх); факти: 0
    AI: '=IF(N(M{r})<>1,0,IF(R{r}="' + MINE_IN + '",N{r},IF(R{r}="' + MINE_SET_ASIDE + '",-N{r},IF(OR(I{r}="",' + inList('I{r}', TYPES_IN.concat([T_RESERVE])) +
      ',AG{r}="' + K_FOP + '"),0,-N{r}))))',
    // чернетка з банку (без категорії, червоний переказ, «⏳ в обробці»): гроші вже рухались, тож на картці сума банку (версія 24)
    AH: '=IF(B{r}="","",IF(AND(M{r}=2,Y{r}<>""),N(AA{r}),IF(I{r}="","",IF(I{r}="' + T_RESERVE + '",0,IF(' + inList('I{r}', TYPES_IN) + ',O{r},-O{r})))))',
    AG: '=IF(AF{r}="","' + K_MAIN + '",IFERROR(VLOOKUP(AF{r},\'' + ACC_SHEET + '\'!$A$' + ACC_FIRST + ':$D$' + ACC_LAST + ',4,FALSE)&"","' + K_MAIN + '"))',
    // залишок основної картки; переказ між своїми з банку (версія 0.5.18): сумою банку, бо гроші справді прийшли чи пішли з картки (грейс бачить погашення);
    // версія 0.5.19 (крок 44): будь-який рядок з банку сумою банку, незалежно від типу («Резерв» теж; «разом з»: уся сума в першому рядку, у «#2» нуль)
    L: '=IF(OR(AND(C{r}="' + CAT_OWN_MOVE + '",Y{r}<>""),AND(B{r}<>"",Y{r}<>"",AA{r}<>"")),IF(OR(AG{r}="' + K_MAIN + '",AG{r}=""),N(AA{r}),0),' +
      'IF(AH{r}="","",IF(OR(AG{r}="' + K_MAIN + '",AG{r}=""),AH{r},0)))',
    M: '=IF(OR(A{r}="",B{r}=""),0,IF(OR(E{r}="' + STATUS_DONE + '",E{r}="' + STATUS_WAIT + '"),' + J_DONE_M + ',IF(OR(E{r}="' + STATUS_DRAFT + '",C{r}="' + CAT_TRANSFER + '",C{r}=""),2,IF(OR(E{r}="' + STATUS_PLAN + '",E{r}="' + STATUS_REG +
      '"),1,IF(AND(E{r}="",N(A{r})>TODAY()),1,0)))))',
    N: '=IF(M{r}=1,N(B{r}),0)',
    O: '=IF(B{r}="","",IF(M{r}>=1,0,B{r}))',
    P: '=IF(OR(A{r}="",B{r}=""),"",IF(F{r}<>"",F{r},IFERROR(INDEX(' + dict('D') + ',MATCH(C{r},' + dict('A') + ',0))&"","")))',
    R: '=IF(C{r}="","",IFERROR(INDEX(' + dict('E') + ',MATCH(C{r},' + dict('A') + ',0))&"",""))',
    Q: '=IF(OR(A{r}="",B{r}=""),"",IF(OR(R{r}="' + MINE_IN + '",R{r}="' + MINE_SET_ASIDE + '"),' + incomeMonthF_('A{r}') + ',' + budgetMonthF_('A{r}') + '))',
    // надходження в «мої»; чернетка з банку (версія 33): гроші вже прийшли, тож рахується сумою банку (без категорії чи «↔ переказ»: надходження в «мої»)
    S: '=IF(OR(Q{r}="",N(Q{r})<' + start + ',AG{r}="' + K_FOP + '"),0,IF(AND(M{r}=2,Y{r}<>""),IF(OR(R{r}="' + MINE_IN + '",R{r}="' + MINE_SET_ASIDE + '",AND(' + unknown +
      ',N(AA{r})>0)),N(AA{r}),0),IF(R{r}="' + MINE_IN + '",O{r},IF(R{r}="' + MINE_SET_ASIDE + '",-O{r},0))))',
    // списання з «моїх»: витрата (зі знаком мінус для рахунку) або повернення за покупку (мінус у витратах: від'ємне списання, гроші назад);
    // чернетка з банку (версія 33): сумою банку, без категорії чи «↔ переказ» теж (гроші вже пішли, хоч ще не розібрано)
    T: '=IF(OR(Q{r}="",N(Q{r})<' + start + ',AG{r}="' + K_FOP + '"),0,IF(AND(M{r}=2,Y{r}<>""),IF(AND(R{r}<>"' + MINE_SET_ASIDE + '",OR(' + unknown + ',' + inList('I{r}', TYPES_OUT) +
      '),OR(N(AA{r})<0,NOT(' + unknown + '))),-N(AA{r}),0),IF(OR(N(AH{r})<0,AND(N(O{r})<0,N(AH{r})>0)),O{r},0)))',
    U: '=IF(OR(Q{r}="",N(Q{r})<' + start + '),"",SUMIFS($S$' + J_FIRST + ':$S$' + J_LAST + ',$AJ$' + J_FIRST + ':$AJ$' + J_LAST + ',AJ{r},$A$' + J_FIRST +
      ':$A$' + J_LAST + ',"<"&A{r})-SUMIFS($T$' + J_FIRST + ':$T$' + J_LAST + ',$AJ$' + J_FIRST + ':$AJ$' + J_LAST + ',AJ{r},$A$' + J_FIRST + ':$A$' + J_LAST +
      ',"<"&A{r})+SUMIFS($S{r}:$S$' + J_LAST + ',$AJ{r}:$AJ$' + J_LAST + ',AJ{r},$A{r}:$A$' + J_LAST + ',A{r})-SUMIFS($T{r}:$T$' + J_LAST + ',$AJ{r}:$AJ$' + J_LAST +
      ',AJ{r},$A{r}:$A$' + J_LAST + ',A{r}))',
    // версія 0.5.26 (B-44): повернення (T від'ємне) спершу зменшує «з ліміту»: рівно на стільки, на скільки «мої» до нього були в мінусі
    V: '=IF(N(T{r})=0,0,IF(T{r}>0,MIN(T{r},MAX(0,N(U{r})+T{r})),T{r}-MAX(T{r},MIN(0,N(U{r})+T{r}))))',
    W: '=ROUND(N(T{r})-N(V{r}),2)',
    X: '=IF(N(W{r})=0,"",IF(H{r}="","без причини",H{r}))',
    // період «моїх» (версія 34): дата зарплати, з якої він почався; дата, коли тут «мої» йдуть з плюса в мінус (для шапки й Telegram)
    // версія 0.5.28 (B-38): план з минулою датою (не зарплата, що відкриває період) рахується в нинішньому періоді, а не в тому, що вже закрився
    AJ: '=IF(OR(A{r}="",B{r}=""),"",IFERROR(IF(AND(' + overdue + ',NOT(' + open.replace('AJ{r}=A{r},', '') + ')),' + curPeriod + ',1/0),' +
      periodKeyF_('A{r}', 'Q{r}', 'IF(M{r}=1,' + PAY_ANY + ',' + PAY_ACTUAL + ')') + '))',   // план: і плани зарплат; факт: лише справжні
    AK: '=IF(ISNUMBER(J{r}),IF(AND(J{r}<0,J{r}-IF(M{r}=1,N(AI{r}),N(S{r})-N(T{r}))>=0),IF(' + overdue + ',TODAY(),A{r}),""),"")',
  };
}

function buildJournal_(ss) {
  const sh = ensureSize_(sheetOf_(ss, JOURNAL), J_LAST, colNum_(J_SERVICE_LAST));
  if (!headerIsNew_(ss)) {                                         // нова шапка (25_Header.gs) замінює заголовок і підказку
    sh.getRange(1, 1).setValue('📒 Журнал').setFontWeight('bold').setFontSize(14);
    sh.getRange(2, 1).setValue('Пишіть у рядки нижче: дата, ' + J_SUM_HINT + ', категорія зі списку, статус. Решту рахують формули. ' +
      'Сірі колонки праворуч службові: не правте.').setFontColor('#5f6368');
  }
  const last = colNum_(J_SERVICE_LAST);
  const heads = [];
  for (let c = 1; c <= last; c++) heads.push(J_HEADERS[colStr_(c)] || '');
  sh.getRange(J_HEAD, 1, 1, last).setValues([heads]).setFontWeight('bold').setWrap(true);
  const fs = journalFormulas_(), n = J_LAST - J_FIRST + 1;
  Object.keys(fs).forEach(col => {
    const rows = [];
    for (let r = J_FIRST; r <= J_LAST; r++) rows.push([rowF_(fs[col], r)]);
    setF_(sh.getRange(J_FIRST, colNum_(col), n, 1), rows);
  });
  const dv = (rng, rule) => sh.getRange(rng).setDataValidation(rule.setAllowInvalid(true).build());
  dv('E' + J_FIRST + ':E' + J_LAST, SpreadsheetApp.newDataValidation().requireValueInList(STATUSES));
  dv('C' + J_FIRST + ':C' + J_LAST, SpreadsheetApp.newDataValidation().requireValueInRange(ss.getSheetByName(DICT_SHEET).getRange('A' + D_FIRST + ':A' + D_LAST)));
  dv('F' + J_FIRST + ':F' + J_LAST, SpreadsheetApp.newDataValidation().requireValueInRange(ss.getSheetByName(DICT_SHEET).getRange('I' + D_HOLES_FIRST + ':I' + D_HOLES_LAST)));
  dv('H' + J_FIRST + ':H' + J_LAST, SpreadsheetApp.newDataValidation().requireValueInRange(ss.getSheetByName(DICT_SHEET).getRange('K' + D_REASONS_FIRST + ':K' + D_REASONS_LAST)));
  const set = ss.getSheetByName(SETTINGS_SHEET);
  if (set) dv('G' + J_FIRST + ':G' + J_LAST, SpreadsheetApp.newDataValidation().requireValueInRange(set.getRange('B' + SET_MEMBERS_FIRST + ':B' + SET_SHARED_ROW)));
  sh.getRange('A' + J_FIRST + ':A' + J_LAST).setNumberFormat('dd.mm.yyyy');
  sh.getRange('B' + J_FIRST + ':B' + J_LAST).setNumberFormat('#,##0.00');
  sh.getRange('J' + J_FIRST + ':J' + J_LAST).setNumberFormat('#,##0');
  journalForecastLook_(sh);
  sh.getRange(JC.bankId + J_FIRST + ':' + JC.order + J_LAST).setNumberFormat('@');
  sh.getRange(JC.bankAmt + J_FIRST + ':' + JC.bankAmt + J_LAST).setNumberFormat('#,##0.00');
  sh.getRange(JC.bankBal + J_FIRST + ':' + JC.bankBal + J_LAST).setNumberFormat('#,##0.00');
  sh.getRange(JC.order + J_FIRST + ':' + JC.order + J_LAST).setNumberFormat('0');
  sh.getRange(JC.period + J_FIRST + ':' + JC.cross + J_LAST).setNumberFormat('dd.mm.yyyy');
  journalColors_(sh);
  sh.setFrozenRows(J_HEAD);
  sh.hideColumns(colNum_(J_SERVICE_FIRST), last - colNum_(J_SERVICE_FIRST) + 1);
  return sh;
}

/*
 * Кольори рядків. Формули умовного форматування без ком (лише * і +): так вони працюють у таблиці з будь-яким
 * регіоном (в українському між аргументами «;»).
 */
const J_BEFORE = 'до старту';
const K_GAP = '⛔', K_LOW = '⚠', K_LIMIT = '▲', K_NEW = '▶', K_LATE = '⏰', J_PLAN_BG = '#e8f0fe';
const J_CF = [
  // плани з прогнозом (версія 0.5.13): ці правила раніше за синій «план», щоб їх було видно; ⛔ з версії 34 лише сама клітинка «Прогнозу».
  // Версія 36: план синій усім рядком (A…K); у клітинці діє перше правило, тож плани з ▶, ⚠, ▲ і мінусом у J мають синій фон у своїх правилах
  { f: '=LEFT($K5)="' + K_GAP + '"', bg: '#f8cfcb', fc: '#a50e0e', cols: 'K:K' },
  { f: '=$E5="' + STATUS_WAIT + '"', bg: '#f1ecfb', fc: '#5b3fa8', cols: 'A:K' },                 // ⏳ чекаємо (версія 0.9.0): бузковий, щоб не плутати з планом
  { f: '=$M5=3', bg: '#f1f3f4', fc: '#9aa0a6', cols: 'A:K' },                               // ☑ план виконано (версія 39): сірий (K у нього порожня)
  { f: '=(LEFT($K5)="' + K_NEW + '")*($M5=1)', bg: J_PLAN_BG, fc: '#137333', cols: 'K:K' },
  { f: '=LEFT($K5)="' + K_NEW + '"', fc: '#137333', cols: 'K:K' },
  { f: '=LEFT($K5)="' + K_LOW + '"', bg: '#ffe7a3', fc: '#5c4400', cols: 'B:C' },
  { f: '=LEFT($K5)="' + K_LIMIT + '"', bg: '#fde3cf', fc: '#8a3d00', cols: 'B:C' },
  { f: '=LEFT($K5)="' + K_LOW + '"', bg: J_PLAN_BG, fc: '#7a5c00', cols: 'K:K' },          // ⚠ і ▲ бувають лише в планах
  { f: '=LEFT($K5)="' + K_LIMIT + '"', bg: J_PLAN_BG, fc: '#b5490a', cols: 'K:K' },
  // версія 0.5.28 (B-38): план з минулою датою: дата й «Прогноз» темно-червоні на синьому (рядок стоїть угорі, серед сьогоднішніх)
  { f: '=LEFT($K5)="' + K_LATE + '"', bg: J_PLAN_BG, fc: '#b3261e', cols: 'A:A' },
  { f: '=LEFT($K5)="' + K_LATE + '"', bg: J_PLAN_BG, fc: '#b3261e', cols: 'K:K' },
  { f: '=($B5<>"")*(($C5="' + CAT_TRANSFER + '")+($C5=""))*($E5<>"' + STATUS_DRAFT + '")', bg: '#f8cfcb', fc: '#a50e0e', cols: 'A:H' },
  { f: '=($A5="")*(N($A4)>TODAY())', bg: '#fbbc04', cols: 'A:H' },
  { f: '=$E5="' + STATUS_DRAFT + '"', bg: '#fff4c2', cols: 'A:H' },
  { f: '=($M5=1)*(N($J5)<0)', bg: J_PLAN_BG, fc: '#c5221f', cols: 'J:J' },                // план у мінусі: синій фон, червоне число
  { f: '=$M5=1', bg: J_PLAN_BG, fc: '#1a56b0', cols: 'A:K' },
  // з ліміту (версія 0.5.11): «Причина» яскраво, поки порожня; сума й категорія помаранчеві; «Мої після операції» нижче нуля червоні
  { f: '=($W5>0)*($H5="")', bg: '#f9b26c', fc: '#5c2500', cols: 'H:H' },
  { f: '=N($W5)>0', bg: '#fde3cf', fc: '#8a3d00', cols: 'B:C' },
  { f: '=($J5<>"")*(N($J5)<0)', fc: '#c5221f', cols: 'J:J' },
  { f: '=$J5="' + J_BEFORE + '"', fc: '#9aa0a6', cols: 'J:J' },
];

function journalColors_(sh) {
  const mine = J_CF.map(x => x.f);
  const keep = sh.getConditionalFormatRules().filter(r => {
    const b = r.getBooleanCondition && r.getBooleanCondition();
    return !(b && mine.indexOf(String(b.getCriteriaValues()[0])) >= 0);
  });
  const rules = J_CF.map(x => {
    const c = x.cols.split(':');
    let b = SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(x.f);
    if (x.bg) b = b.setBackground(x.bg);
    if (x.fc) b = b.setFontColor(x.fc);
    return b.setRanges([sh.getRange(c[0] + J_FIRST + ':' + c[1] + J_LAST)]).build();
  });
  sh.setConditionalFormatRules(rules.concat(keep));
}

/* ---------- зайнята частина журналу (версія 0.5.24, фаза 3 оптимізації) ---------- */

/*
 * У журналі 3000 рядків, а зайнято зазвичай третину. Скрипт читав усі 3000 щоразу: 111 тис. клітинок за одне читання, по кілька разів за запуск.
 * Тепер читається лише зайнята частина із запасом, а решта рядків доповнюється порожніми в пам'яті: ті, хто користується журналом, отримують
 * рівно те саме, що й раніше (усі 3000 рядків). Скільки читати:
 *  - підказка: скільки рядків було зайнято востаннє (за копією для захисту; у межах запуску за попереднім читанням) плюс запас J_SPAN_PAD;
 *  - перевірка щоразу: таблиця сама підтверджує, що нижче порожньо в A…H і Y…AF (isBlank: без читання клітинок).
 * Не порожньо (вставили рядки далеко внизу), копії для захисту ще немає чи перевірка не вдалась: читається все, як раніше.
 * Формули порожнього рядка дають те саме в кожному рядку (залежать лише від його порожніх A…H, Y…AF), тож недочитані рядки беруть значення
 * формул з останнього прочитаного порожнього.
 */
const J_SPAN_STEP = 100, J_SPAN_PAD = 60;
let J_SPAN_ = 0;                                                         // у межах запуску: скільки рядків читати (0: ще не знаємо)

/** Чиста функція: скільки рядків читати, якщо зайнято used: із запасом, кратно J_SPAN_STEP, не більше за весь журнал. */
function journalSpanOf_(used) { return Math.min(J_LAST - J_FIRST + 1, Math.ceil((Math.max(0, used) + J_SPAN_PAD) / J_SPAN_STEP) * J_SPAN_STEP); }

/** Скільки рядків журналу від J_FIRST читати, щоб нижче напевно лишились тільки порожні. → число рядків (увесь журнал, якщо певності немає) */
function journalSpan_(ss, sh) {
  const all = J_LAST - J_FIRST + 1;
  let n = J_SPAN_;
  if (!n) {
    const sw = ss.getSheetByName(SHADOW_SHEET);
    if (!sw) return all;
    n = journalSpanOf_(sw.getLastRow() - J_FIRST + 1);
  }
  if (n >= all) return all;
  try {
    if (sh.getRange(J_FIRST + n, 1, all - n, J_INPUT_N).isBlank() && sh.getRange(J_FIRST + n, colNum_(JC.bankId), all - n, J_MOVE_N).isBlank()) return n;
  } catch (e) { /* не вдалося перевірити: читаємо все */ }
  return all;
}

/** Чиста функція: скільки рядків зайнято (номер останнього з чимось в A…H чи Y…AF). ah: [[A…H]], bk: [[Y…AF]] або null (тоді ah: рядки A…AK). */
function journalUsedN_(ah, bk) {
  const empty = x => x === '' || x === null || x === undefined, y = colNum_(JC.bankId) - 1;
  for (let i = ah.length - 1; i >= 0; i--) {
    const r = ah[i];
    for (let c = 0; c < J_INPUT_N; c++) if (!empty(r[c])) return i + 1;
    if (bk) { const b = bk[i] || []; for (let c = 0; c < J_MOVE_N; c++) if (!empty(b[c])) return i + 1; }
    else for (let c = y; c < y + J_MOVE_N && c < r.length; c++) if (!empty(r[c])) return i + 1;
  }
  return 0;
}

/** A…H і Y…AF усіх рядків журналу (для сортування й копії захисту): читається зайнята частина, решта доповнюється порожніми. → { ah, bk } */
function journalInputs_(ss, sh) {
  const all = J_LAST - J_FIRST + 1, n = journalSpan_(ss, sh);
  const ah = sh.getRange(J_FIRST, 1, n, J_INPUT_N).getValues(), bk = sh.getRange(J_FIRST, colNum_(JC.bankId), n, J_MOVE_N).getValues();
  J_SPAN_ = journalSpanOf_(journalUsedN_(ah, bk));
  for (let i = n; i < all; i++) { ah.push(['', '', '', '', '', '', '', '']); bk.push(['', '', '', '', '', '', '', '']); }
  return { ah: ah, bk: bk };
}

/**
 * Журнал рядками (значення A…AE) одним читанням. key: дата 'yyyy-MM-dd'; blank: A…H порожні;
 * bank: [номер, опис, сума зі знаком, MCC, час, залишок після]; ord: черговість запису.
 * Версія 0.5.24: з таблиці читається лише зайнята частина (journalSpan_), повертаються, як і раніше, усі рядки.
 */
function readJournal_(ss) {
  const sh = ss.getSheetByName(JOURNAL), tz = ss.getSpreadsheetTimeZone(), kinds = accKinds_(ss), t0 = PERF_ ? Date.now() : 0;
  const all = J_LAST - J_FIRST + 1, w = Math.min(J_READ_N, sh.getMaxColumns()), n = journalSpan_(ss, sh);   // таблиця до кроку 34: без AJ, AK
  const v = sh.getRange(J_FIRST, 1, n, w).getValues(), used = journalUsedN_(v, null);
  J_SPAN_ = journalSpanOf_(used);
  if (n < all) {
    // зразок порожнього рядка для решти: прочитаний порожній із цілими формулами («Стан» 0), інакше останній прочитаний чи наступний за ними
    const st = colNum_(JC.state) - 1;
    let tpl = null;
    for (let i = n - 1; i >= used && !tpl; i--) if (v[i][st] === 0) tpl = v[i];
    if (!tpl) tpl = used < n ? v[n - 1] : sh.getRange(J_FIRST + n, 1, 1, w).getValues()[0];
    for (let i = n; i < all; i++) v.push(tpl);
  }
  if (PERF_) { PERF_.rj.push(Date.now() - t0); (PERF_.rn = PERF_.rn || []).push(n); }   // секундомір: скільки тривало читання (0.5.22) і скільки рядків прочитано (0.5.24)
  const empty = x => x === '' || x === null || x === undefined;
  return v.map((r, i) => ({
    row: J_FIRST + i, key: dateKey_(r[0], tz), a: r[0], b: r[1], c: String(r[2] === null ? '' : r[2]), d: String(r[3] || ''), e: String(r[4] || ''),
    f: String(r[5] || ''), g: String(r[6] || ''), h: String(r[7] || ''), i: String(r[8] || ''), j: r[9], k: String(r[10] || ''), ai: r[34],
    l: r[11], m: String(r[4] || '') === STATUS_DONE || String(r[4] || '') === STATUS_WAIT ? J_DONE_M : r[12], o: r[14], p: String(r[15] || ''), q: r[16], r: String(r[17] || ''), s: r[18], t: r[19], v: r[21], w: r[22], x: String(r[23] || ''),
    aj: r[35], ak: r[36], ajKey: dateKey_(r[35], tz),
    bank: r.slice(24, 24 + BANK_N), ord: r[30], acct: String(r[31] || ''), kind: r[31] ? kinds[String(r[31])] || K_MAIN : K_MAIN, all: r[33],
    blank: r.slice(0, J_INPUT_N).every(empty),
  }));
}

/** «Рахунки»: назва → вид (порожній вид: основна картка). */
function accKinds_(ss) {
  const a = ss.getSheetByName(ACC_SHEET), out = {};
  if (!a) return out;
  a.getRange(ACC_FIRST, 1, ACC_LAST - ACC_FIRST + 1, 4).getValues().forEach(r => { if (String(r[0]).trim()) out[String(r[0]).trim()] = String(r[3] || '') || K_MAIN; });
  return out;
}
