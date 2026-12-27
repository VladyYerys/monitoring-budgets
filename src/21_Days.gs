/** 21_Days.gs: Аркуш «Дні»: баланси по днях від початку минулого місяця до кінця наступного. */

/*
 * Дні рядками (зручно на телефоні), ≈ 90 рядків, вікно зсувається саме з датою.
 * Колонки: надходження і списання дня, контрольна точка банку, на картці на кінець дня, борг за лімітом,
 * кредитний ліміт, доступно з лімітом, «мої» на кінець дня (у періоді від зарплати), плани дня, прогноз за планом, «як зараз»
 * і для «Прогнозу» журналу: доступно з лімітом за планом (N), до якого дня розрив (O), текст дня (P); Q: тижневі плани бюджетів
 * дня (у «як зараз» не віднімаються вдруге: звичний темп їх уже має). Версія 0.5.28: плани з минулою датою стоять у сьогоднішньому дні (J, K);
 * темп (B3) без оплат, які вже є планами «Регулярних» (E3 пише скрипт: paceCovered_).
 * На картці: остання контрольна точка банку + усі рухи журналу після неї (як «Залишок» в особистій моделі).
 */

const DAYS_ROWS = 93;                                     // 31 + 31 + 31
/** Версія 0.5.28 (B-39): скільки з витрат останніх 30 днів уже стоїть планами (оплати за «Регулярними»): пише синхронізація планів, темп їх не рахує. */
const DAYS_COVER = 'E3', DAYS_COVER_LABEL = 'D3', DAYS_COVER_TEXT = 'з них оплати за планами «Регулярних» (пише скрипт; темп без них)';
const DAYS_HEAD = ['Дата', 'Надходження', 'Списання', 'Контрольна точка (на початок дня)', 'На картці (кінець дня)', 'Борг за лімітом',
  'Кредитний ліміт', 'Доступно з лімітом', 'Мої (кінець дня)', 'План: надходження', 'План: списання', 'Прогноз за планом', 'Як зараз',
  'Доступно з лімітом за планом', 'Розрив за планом: до', 'Прогноз дня (для журналу)', 'План: бюджети тижнями'];

function daysFormulas_(r, first) {
  const L = J_RANGE(JC.signed), A = J_RANGE(JC.date), N = J_RANGE(JC.plan), I = J_RANGE(JC.type);
  const cpA = CP_RANGE('A'), cpB = CP_RANGE('B'), cpC = CP_RANGE('C');
  // m1: бюджетний місяць дня (від зарплати до зарплати: після зарплати місяця вже наступний), версії 0.5.12 і 30;
  // pk: період «моїх» дня (з версії 34: від кожної зарплати, з версії 37 лише тієї, що справді прийшла; без зарплат на «Регулярних»: бюджетний місяць)
  const start = 'DATE(YEAR(' + SET_REF('start') + '),MONTH(' + SET_REF('start') + '),1)', m1 = budgetMonthF_('$A' + r), pk = periodKeyF_('$A' + r, m1, PAY_ACTUAL);
  const blank = f => '=IF($A' + r + '="","",' + f + ')';
  const prev = r - 1, last = DAYS_FIRST + DAYS_ROWS - 1;
  const close = 'N(IFERROR(INDEX($J$' + DAYS_FIRST + ':$J$' + last + ',MATCH($O' + r + '+1,$A$' + DAYS_FIRST + ':$A$' + last + ',0)),0))';   // надходження за планом наступного дня
  // версія 0.5.28 (B-38): плани з минулою датою рахуються сьогоднішнім днем (у минулих днях планів немає: там уже факт)
  const day = 'IF($A' + r + '=TODAY(),"<="&$A' + r + ',$A' + r + ')', plans = f => blank('IF($A' + r + '<TODAY(),0,' + f + ')');
  return [
    r === first ? '=EOMONTH(TODAY(),-2)+1' : '=IF($A' + prev + '="","",IF($A' + prev + '+1>EOMONTH(TODAY(),1),"",$A' + prev + '+1))',
    blank('SUMIFS(' + L + ',' + A + ',$A' + r + ',' + L + ',">0")'),
    blank('-SUMIFS(' + L + ',' + A + ',$A' + r + ',' + L + ',"<0")'),
    blank('IF(COUNTIFS(' + cpA + ',$A' + r + ',' + cpB + ',"<>")=0,"",SUMIFS(' + cpB + ',' + cpA + ',$A' + r + '))'),
    blank('IF($D' + r + '<>"",$D' + r + ',' + (r === first ? cardAt_('($A' + r + '-1)') : 'N($E' + prev + ')') + ')+$B' + r + '-$C' + r),
    blank('IF(N($E' + r + ')<0,-$E' + r + ',0)'),
    blank('IFERROR(SUMIFS(' + cpC + ',' + cpA + ',MAXIFS(' + cpA + ',' + cpA + ',"<="&$A' + r + ',' + cpC + ',"<>")),0)'),
    blank('$E' + r + '+$G' + r),
    blank('IF(' + m1 + '<' + start + ',"",SUMIFS(' + J_RANGE(JC.mineIn) + ',' + J_RANGE(JC.period) + ',' + pk + ',' + A + ',"<="&$A' + r + ')-SUMIFS(' +
      J_RANGE(JC.out) + ',' + J_RANGE(JC.period) + ',' + pk + ',' + A + ',"<="&$A' + r + '))'),
    plans('SUMIFS(' + N + ',' + A + ',' + day + ',' + I + ',"' + T_IN + '")+SUMIFS(' + N + ',' + A + ',' + day + ',' + I + ',"' + T_CORR_IN + '")'),
    plans('SUMIFS(' + N + ',' + A + ',' + day + ')-$J' + r + '-SUMIFS(' + N + ',' + A + ',' + day + ',' + I + ',"' + T_RESERVE + '")'),
    blank('IF($A' + r + '<TODAY(),$E' + r + ',' + (r === first ? '$E' + r : 'IF($A' + r + '=TODAY(),$E' + r + ',N($L' + prev + '))') + '+$J' + r + '-$K' + r + ')'),
    // «як зараз»: план мінус звичний темп; тижневі плани бюджетів (версія 35) уже в темпі, тож їх назад (Q), щоб не двічі
    blank('IF($A' + r + '<=TODAY(),$L' + r + ',$L' + r + '-$B$3*($A' + r + '-TODAY())+SUMIFS($Q$' + DAYS_FIRST + ':$Q$' + last + ',$A$' + DAYS_FIRST + ':$A$' + last +
      ',">"&TODAY(),$A$' + DAYS_FIRST + ':$A$' + last + ',"<="&$A' + r + '))'),
    // версія 34: для «Прогнозу» журналу: доступно з лімітом за планом (N), до якого дня триває розрив (O), текст дня (P: ⛔ з тим, до якого дня
    // й що закриє; ⚠ мало запасу). Журнал бере P на останньому плані дня, тож розрив пишеться раз на день.
    blank('$L' + r + '+N($G' + r + ')'),
    blank('IF($N' + r + '<0,IF(AND($A' + (r + 1) + '<>"",N($N' + (r + 1) + ')<0),$O' + (r + 1) + ',$A' + r + '),"")'),
    blank('IF($N' + r + '<0,"' + K_GAP + ' бракує "&TEXT(-$N' + r + ',"#,##0")&" ₴"&IF($O' + r + '>$A' + r + '," · до "&TEXT($O' + r + ',"dd.mm"),"")&IF(' + close + '>0,IF($O' + r +
      '>$A' + r + ',", "," · ")&"закриє надходження "&TEXT($O' + r + '+1,"dd.mm"),""),IF($N' + r + '<N(' + SET_REF('margin') + '),"' + K_LOW +
      ' на картці з лімітом лишиться "&TEXT($N' + r + ',"#,##0")&" ₴",""))'),
    blank('SUMIFS(' + N + ',' + A + ',$A' + r + ',' + J_RANGE(JC.note) + ',"' + BUD_TAG + '*")'),
  ];
}

/**
 * Підсумки «Днів» (B2:C4). Найнижча точка лише від сьогодні (версія 19): минулі дні до першої контрольної точки банку
 * відновлюються назад лише з фактів, тож там бувають неможливі числа.
 */
function daysTop_(sh) {
  const lastRow = DAYS_FIRST + DAYS_ROWS - 1, Lr = '$L$' + DAYS_FIRST + ':$L$' + lastRow, Mr = '$M$' + DAYS_FIRST + ':$M$' + lastRow, Ar = '$A$' + DAYS_FIRST + ':$A$' + lastRow;
  const A = J_RANGE(JC.date), O = J_RANGE(JC.fact), I = J_RANGE(JC.type);
  sh.getRange(2, 1, 3, 1).setValues([['Найнижча точка за планом (від сьогодні)'], ['Темп витрат за 30 днів без оплат за планами, ₴/день'], ['Найнижча точка «як зараз» (від сьогодні)']]);
  sh.getRange(DAYS_COVER_LABEL).setValue(DAYS_COVER_TEXT).setFontColor('#5f6368');
  if (sh.getRange(DAYS_COVER).getValue() === '') sh.getRange(DAYS_COVER).setValue(0);
  sh.getRange(DAYS_COVER).setNumberFormat('#,##0');
  setF_(sh.getRange(2, 2, 3, 2), [
    ['=MINIFS(' + Lr + ',' + Ar + ',">="&TODAY())', '=IFERROR(INDEX(FILTER(' + Ar + ',' + Lr + '=B2,' + Ar + '>=TODAY()),1),"")'],
    // версія 0.5.28 (B-39): без оплат, що вже стоять планами (E3 пише синхронізація «Регулярних»): інакше «як зараз» рахує їх двічі
    ['=MAX(0,SUMIFS(' + O + ',' + I + ',"' + T_SPEND + '",' + A + ',">="&(TODAY()-30),' + A + ',"<"&TODAY())-N($' + DAYS_COVER.charAt(0) + '$' + DAYS_COVER.slice(1) + '))/30', ''],
    ['=MINIFS(' + Mr + ',' + Ar + ',">="&TODAY())', '=IFERROR(INDEX(FILTER(' + Ar + ',' + Mr + '=B4,' + Ar + '>=TODAY()),1),"")'],
  ]);
}

function buildDays_(ss) {
  const sh = ensureSize_(sheetOf_(ss, DAYS_SHEET), DAYS_FIRST + DAYS_ROWS, DAYS_HEAD.length), A = J_RANGE(JC.date), O = J_RANGE(JC.fact), I = J_RANGE(JC.type);
  const lastRow = DAYS_FIRST + DAYS_ROWS - 1, Lr = 'L' + DAYS_FIRST + ':L' + lastRow, Mr = 'M' + DAYS_FIRST + ':M' + lastRow, Ar = 'A' + DAYS_FIRST + ':A' + lastRow;
  sh.getRange(1, 1).setValue('📆 Дні').setFontWeight('bold').setFontSize(14);
  daysTop_(sh);
  sh.getRange(DAYS_FIRST - 1, 1, 1, DAYS_HEAD.length).setValues([DAYS_HEAD]).setFontWeight('bold').setWrap(true);
  const rows = [];
  for (let r = DAYS_FIRST; r <= lastRow; r++) rows.push(daysFormulas_(r, DAYS_FIRST));
  setF_(sh.getRange(DAYS_FIRST, 1, DAYS_ROWS, DAYS_HEAD.length), rows);
  sh.getRange(Ar).setNumberFormat('dd.mm.yyyy');
  sh.getRange(DAYS_FIRST, 2, DAYS_ROWS, DAYS_HEAD.length - 1).setNumberFormat('#,##0');
  sh.getRange(DAYS_FIRST, colNum_('O'), DAYS_ROWS, 1).setNumberFormat('dd.mm.yyyy');             // розрив до (дата)
  sh.getRange('C2').setNumberFormat('dd.mm.yyyy'); sh.getRange('C4').setNumberFormat('dd.mm.yyyy');
  sh.setFrozenRows(DAYS_FIRST - 1); sh.setFrozenColumns(1);
  return sh;
}

/**
 * Чиста функція (версія 0.5.28, B-39): скільки з витрат (тип «Витрати», факти) останніх 30 днів уже стоїть планами, тож у темп «як зараз» не йде:
 *  - факти, якими синхронізація цього разу закрила чи зменшила плани «Регулярних» (w.used з regWanted_);
 *  - плани, виконані раніше (їхній місяць синхронізація вже не перебирає): за «✓ факт дд.мм.рррр · сума» в коментарі «☑ план виконано»;
 *  - комісії перекидання для грейсу, коли ввімкнено план «Комісія за грейс»; відсотки «Кредиту готівкою», доки така позика відкрита (вони в її плані);
 *  - «Матеріали для роботи» (55_Work.gs).
 * Борги, заощадження й надходження в темп і так не входять; бюджети на місяць повертає колонка Q «Днів».
 */
function paceCovered_(rows, w, rules, types, today) { return coveredSpend_(rows, (w && w.used) || [], rules, types, addDays_(today, -30), today, today); }
/** Те саме за будь-який проміжок від from до toExcl (не включно): і для «життя» останніх місяців (53_Goal.gs). used: факти, що закрили плани цього разу; by: { категорія: сума }. */
function coveredSpend_(rows, used, rules, types, from, toExcl, today, by) {
  const seen = {}, keys = {}, spend = c => (types || {})[c] === T_SPEND, inWin = k => !!k && k >= from && k < toExcl;
  const fact = (e, key) => e === STATUS_FACT || (e === '' && key <= today);                   // чернетки в темп не входять (O = 0)
  let sum = 0;
  const add = (c, v) => { sum += v; if (by) by[c] = (by[c] || 0) + v; };
  (used || []).forEach(u => {
    keys[u.plan] = 1;
    if (seen[u.row] || !inWin(u.key) || !spend(u.c) || !fact(u.e, u.key)) return;
    seen[u.row] = 1; add(u.c, Number(u.amt) || 0);
  });
  const grace = (rules || []).some(r => r.on && !r.debt && r.name === GRACE_RULE && r.amt > 0), cash = (rules || []).some(r => r.on && r.cash && !r.closed);
  (rows || []).forEach(o => {
    if (o.blank || !o.key) return;
    if (isDone_(o.e)) {
      if (String(o.d).indexOf(REG_TAG) !== 0 || !spend(o.c)) return;
      const p = doneParse_(o.d);
      if (p && !keys[p.key] && inWin(p.date) && p.fact > 0) add(o.c, p.fact);
      return;
    }
    if (o.c === CAT_WORK_OUT) { if (!seen[o.row] && inWin(o.key) && fact(o.e, o.key)) { seen[o.row] = 1; add(o.c, Number(o.b) || 0); } return; }   // матеріали для роботи (0.9.1): їх повертає робота, це не щоденний темп
    if (seen[o.row] || !inWin(o.key) || !spend(o.c) || !fact(o.e, o.key) || !(Number(o.b) > 0)) return;
    const isGrace = grace && String(o.d).indexOf(GRACE_MARK) >= 0;
    const ch = !isGrace && cash && o.bank && o.bank[0] && /списання/i.test(String(o.bank[1])) ? cashOf_(o.bank[1], -1) : null;
    if (isGrace || (ch && ch.kind === 'interest')) { seen[o.row] = 1; add(o.c, Number(o.b) || 0); }
  });
  return round2_(Math.max(0, sum));
}

/** «Дні», E3: оплати за планами за 30 днів (для темпу B3). Пише лише змінене й лише на аркуші з новою формулою темпу. → число або null */
function paceCoverSync_(ss, rows, w, rules, types, today) {
  const sh = ss.getSheetByName(DAYS_SHEET);
  if (!sh || String(sh.getRange('B3').getFormula()).indexOf('$' + DAYS_COVER.charAt(0) + '$' + DAYS_COVER.slice(1)) < 0) return null;
  const v = paceCovered_(rows, w, rules, types, today), c = sh.getRange(DAYS_COVER), cur = c.getValue();
  if (typeof cur !== 'number' || Math.abs(cur - v) >= 0.005) c.setValue(v);
  return v;
}
