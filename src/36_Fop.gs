/** 36_Fop.gs: «ФОП»: групи 1, 2, 3; ставки в таблиці; податки кожного ФОП окремо; ліміт доходу; плани податків у журналі. */

/*
 * Ставки, строки й ліміти: у таблиці «Ставки» (рядок на рік). Змінився закон: поправте чи додайте рядок, код не чіпаєте.
 * ФОП у сім'ї (до 5): ім'я як у колонці «Хто» журналу, група, своя ставка ЄП (рішення місцевої ради), чи платить ВЗ і ЄСВ.
 * Дохід ФОП: факти журналу з категорією «Дохід ФОП» цього учасника (на будь-якому рахунку: ФОП чи картці).
 * Якщо ФОП один, «Хто» не потрібне. Податки по кварталах рахують формули; «✅» або «Сплачено вручну» закривають квартал.
 * Версія 0.6.0: ставка береться за роком самого періоду (ЄСВ за IV квартал 2026 у січні 2027 рахується за 2026-м), а «✅» і «Сплачено вручну»
 * запам'ятовуються окремо для кожного року (рік у B20 можна міняти туди й назад).
 * Плани в журналі («🔁 план регулярний», коментар «[ФОП] …»): ЄП і ВЗ 1 і 2 групи щомісяця до 20-го, ЄСВ до 20-го числа після
 * кварталу, ЄП і ВЗ 3 групи: через 50 днів після кварталу. Сплатили (факт тієї ж категорії поруч зі строком): план зникає.
 * Це підказка, не податкова консультація: строки й ставки перевіряйте в ДПС.
 */

const FOP_RATE_HEAD = 5, FOP_RATE_FIRST = 6, FOP_RATE_LAST = 10;
const FOP_HEAD = 13, FOP_FIRST = 14, FOP_LAST = 18, FOP_YEAR = 'B20', FOP_Q_HEAD = 22, FOP_Q_FIRST = 23;
const FOP_TAG = '[ФОП] ';
const FOP_RATES = [
  [2026, 8647, 3328, 332.8, 1729.4, 5, 1902.34, 864.7, 1, 1444049, 7211598, 10091049,
    'Закон про Держбюджет-2026 і ПКУ (ДПС). ЄП 1 і 2 групи: максимум, ставку вашої громади впишіть у «ФОП у сім\'ї».'],
  [2027, 9546, 3691, 369.1, 1909.2, 5, 2100.12, 954.6, 1, 1594182, 7961364, 11140182,
    'Закон про Держбюджет-2027 (№ 5119-IX від 10.12.2026) і ПКУ (ДПС). ЄП 1 і 2 групи: максимум, ставку вашої громади впишіть у «ФОП у сім\'ї».'],
];
const FOP_YEAR_SWITCH = '-02-21';                         // рік у B20 переходить на новий після строків IV кварталу (ЄСВ 20.01, ЄП і ВЗ 19.02)
const FOP_RATE_COLS = ['Рік', 'Мінімальна зарплата', 'Прожитковий мінімум', 'ЄП 1 група, ₴/міс (макс.)', 'ЄП 2 група, ₴/міс (макс.)', 'ЄП 3 група, %',
  'ЄСВ, ₴/міс', 'ВЗ 1 і 2 група, ₴/міс', 'ВЗ 3 група, %', 'Ліміт доходу 1 група', 'Ліміт 2 група', 'Ліміт 3 група', 'Джерело'];
const QN = ['I', 'II', 'III', 'IV'];
/** Поруч з роком: підказка, а якщо ставок цього року в таблиці «Ставки» немає: попередження (рахує за найновішим рядком). */
const FOP_YEAR_HINT = '=IF(COUNTIF($A$' + FOP_RATE_FIRST + ':$A$' + FOP_RATE_LAST + ',$B$20)=0,"⚠️ ставок на "&$B$20&" рік у таблиці вгорі немає: рахую за найновішим рядком, ' +
  'додайте рядок цього року","рік можна змінити: «✅» і «Сплачено вручну» пам\'ятаються окремо для кожного року; після строків IV кварталу перейде сам")';
function fopYearHint_(sh) { setF_(sh.getRange('C20'), [[FOP_YEAR_HINT]]); sh.getRange('C20').setFontColor('#5f6368'); }

function fopRate_(col) {
  const R = c => '$' + c + '$' + FOP_RATE_FIRST + ':$' + c + '$' + FOP_RATE_LAST;
  return 'IFERROR(INDEX(' + R(col) + ',MATCH($B$20,' + R('A') + ',0)),INDEX(' + R(col) + ',MATCH(MAX(' + R('A') + '),' + R('A') + ',0)))';
}

function buildFop_(ss) {
  const sh = ensureSize_(sheetOf_(ss, FOP_SHEET), FOP_Q_FIRST + 20, 14), tz = ss.getSpreadsheetTimeZone();
  const O = J_RANGE(JC.fact), C = J_RANGE(JC.cat), G = J_RANGE(JC.who), A = J_RANGE(JC.date);
  sh.getRange(1, 1).setValue('🧾 ФОП').setFontWeight('bold').setFontSize(14);
  sh.getRange(2, 1).setValue('Податки кожного ФОП у сім\'ї окремо. Ставки міняйте рядком у таблиці «Ставки». Це підказка, не податкова консультація: ' +
    'строки й ставки перевіряйте в ДПС.').setFontColor('#5f6368');
  sh.getRange(4, 1).setValue('Ставки (рядок на рік)').setFontWeight('bold');
  sh.getRange(FOP_RATE_HEAD, 1, 1, FOP_RATE_COLS.length).setValues([FOP_RATE_COLS]).setFontWeight('bold').setWrap(true);
  sh.getRange(FOP_RATE_FIRST, 1, FOP_RATES.length, FOP_RATES[0].length).setValues(FOP_RATES);
  sh.getRange(12, 1).setValue('ФОП у сім\'ї').setFontWeight('bold');
  sh.getRange(FOP_HEAD, 1, 1, 11).setValues([['Ім\'я (як у «Хто»)', 'Група (1, 2, 3)', 'Своя ставка ЄП: ₴/міс (1, 2 група) або % (3 група)', 'ВЗ (так / ні)',
    'ЄСВ (так / ні)', 'Дохід з початку року', 'Ліміт групи', 'Використано ліміту', 'Стан', 'Сплачено податків за рік (журнал)', 'Хто (службове)']]).setFontWeight('bold').setWrap(true);
  const yr = 'DATE($B$20,1,1)', yr1 = 'DATE($B$20+1,1,1)', inYear = A + ',">="&' + yr + ',' + A + ',"<"&' + yr1;
  const fops = [];
  for (let r = FOP_FIRST; r <= FOP_LAST; r++) {
    const paid = Object.keys(CAT_TAX).map(k => 'SUMIFS(' + O + ',' + C + ',"' + CAT_TAX[k] + '",' + G + ',$K' + r + ',' + inYear + ')').join('+');
    fops.push(['=IF($A' + r + '="","",SUMIFS(' + O + ',' + C + ',"' + CAT_FOP_INCOME + '",' + G + ',$K' + r + ',' + inYear + '))',
      '=IF($A' + r + '="","",CHOOSE(MAX(1,MIN(3,IFERROR(VALUE($B' + r + '&""),1))),' + fopRate_('J') + ',' + fopRate_('K') + ',' + fopRate_('L') + '))',
      '=IF(OR($A' + r + '="",N($G' + r + ')=0),"",$F' + r + '/$G' + r + ')',
      '=IF($A' + r + '="","",IF(N($H' + r + ')>=1,"⛔ понад ліміт",IF(N($H' + r + ')>=0.9,"⚠️ понад 90%",IF(N($H' + r + ')>=0.8,"⚠️ понад 80%","OK"))))',
      '=IF($A' + r + '="","",' + paid + ')',
      '=IF(COUNTA($A$' + FOP_FIRST + ':$A$' + FOP_LAST + ')<=1,"<>✱",$A' + r + ')']);
  }
  setF_(sh.getRange(FOP_FIRST, 6, FOP_LAST - FOP_FIRST + 1, 6), fops);
  sh.getRange('B' + FOP_FIRST + ':B' + FOP_LAST).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['1', '2', '3']).setAllowInvalid(false).build());
  ['D', 'E'].forEach(c => sh.getRange(c + FOP_FIRST + ':' + c + FOP_LAST).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['так', 'ні']).setAllowInvalid(false).build()));
  const set = ss.getSheetByName(SETTINGS_SHEET);
  if (set) sh.getRange('A' + FOP_FIRST + ':A' + FOP_LAST).setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInRange(set.getRange('B' + SET_MEMBERS_FIRST + ':B' + (SET_MEMBERS_FIRST + SET_MEMBERS_N - 1))).setAllowInvalid(true).build());
  sh.getRange('H' + FOP_FIRST + ':H' + FOP_LAST).setNumberFormat('0%');
  sh.getRange('F' + FOP_FIRST + ':G' + FOP_LAST).setNumberFormat('#,##0');
  sh.getRange('J' + FOP_FIRST + ':J' + FOP_LAST).setNumberFormat('#,##0');
  sh.getRange('K' + FOP_FIRST + ':K' + FOP_LAST).setFontColor('#9aa0a6');
  sh.getRange('A20').setValue('Рік:');
  const y0 = Number(Utilities.formatDate(new Date(), tz, 'yyyy'));
  sh.getRange(FOP_YEAR).setValue(y0);
  fopYearHint_(sh);
  PropertiesService.getDocumentProperties().setProperty('fop_seen', String(y0));
  sh.getRange(21, 1).setValue('Квартали').setFontWeight('bold');
  sh.getRange(FOP_Q_HEAD, 1, 1, 14).setValues([['ФОП', 'Квартал', 'Дохід', 'ЄП', 'ВЗ', 'ЄСВ', 'Разом', 'Строк ЄП і ВЗ', 'Строк ЄСВ', 'Сплачено вручну, ₴', '✅',
    'Залишок', 'Початок (службове)', 'Кінець (службове)']]).setFontWeight('bold').setWrap(true);
  const q = [];
  for (let f = 0; f < FOP_LAST - FOP_FIRST + 1; f++) {
    const fr = FOP_FIRST + f, name = '$A$' + fr, grp = 'IFERROR(VALUE($B$' + fr + '&""),0)', own = '$C$' + fr;   // група з меню може бути текстом «3»
    for (let k = 1; k <= 4; k++) {
      const n = FOP_Q_FIRST + f * 4 + k - 1, M = '$M' + n, N = '$N' + n, on = '$A' + n + '=""';
      q.push(['=IF(' + name + '="","",' + name + ')', '="' + QN[k - 1] + ' кв."',
        '=IF(' + on + ',"",SUMIFS(' + O + ',' + C + ',"' + CAT_FOP_INCOME + '",' + G + ',$K$' + fr + ',' + A + ',">="&' + M + ',' + A + ',"<"&' + N + '))',
        '=IF(' + on + ',"",IF(' + grp + '=3,$C' + n + '*IF(' + own + '="",' + fopRate_('F') + ',' + own + ')/100,3*IF(' + own + '="",IF(' + grp + '=1,' + fopRate_('D') + ',' + fopRate_('E') + '),' + own + ')))',
        '=IF(OR(' + on + ',$D$' + fr + '="ні"),0,IF(' + grp + '=3,$C' + n + '*' + fopRate_('I') + '/100,3*' + fopRate_('H') + '))',
        '=IF(OR(' + on + ',$E$' + fr + '="ні"),0,3*' + fopRate_('G') + ')',
        '=IF(' + on + ',"",N($D' + n + ')+N($E' + n + ')+N($F' + n + '))',
        '=IF(' + on + ',"",IF(' + grp + '=3,' + N + '-1+50,DATE(YEAR(' + M + '),MONTH(' + M + ')+2,20)))',
        '=IF(' + on + ',"",DATE(YEAR(' + N + '),MONTH(' + N + '),20))', '', '',
        '=IF(' + on + ',"",IF($K' + n + '="✅",0,MAX(0,N($G' + n + ')-N($J' + n + '))))',
        '=DATE($B$20,' + ((k - 1) * 3 + 1) + ',1)', '=EDATE($M' + n + ',3)']);
    }
  }
  setF_(sh.getRange(FOP_Q_FIRST, 1, q.length, 14), q);
  sh.getRange('K' + FOP_Q_FIRST + ':K' + (FOP_Q_FIRST + q.length - 1)).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['✅']).setAllowInvalid(true).build());
  sh.getRange('C' + FOP_Q_FIRST + ':G' + (FOP_Q_FIRST + q.length - 1)).setNumberFormat('#,##0.00');
  sh.getRange('L' + FOP_Q_FIRST + ':L' + (FOP_Q_FIRST + q.length - 1)).setNumberFormat('#,##0.00');
  sh.getRange('H' + FOP_Q_FIRST + ':I' + (FOP_Q_FIRST + q.length - 1)).setNumberFormat('dd.mm.yyyy');
  sh.getRange('M' + FOP_Q_FIRST + ':N' + (FOP_Q_FIRST + q.length - 1)).setNumberFormat('dd.mm.yyyy').setFontColor('#9aa0a6');
  return sh;
}

/* ---------- ФОП у JS (для планів і Telegram: ті самі правила, що й формули) ---------- */

/** ФОП з аркуша: [{name, group, own, vz, esv, row}] і ставки року. */
function fopList_(ss) {
  const sh = ss.getSheetByName(FOP_SHEET);
  if (!sh) return [];
  return sh.getRange(FOP_FIRST, 1, FOP_LAST - FOP_FIRST + 1, 5).getValues().map((r, i) => ({ row: FOP_FIRST + i, name: String(r[0]).trim(),
    group: Number(r[1]) || 0, own: r[2] === '' || r[2] === null ? null : Number(r[2]), vz: String(r[3]).trim() !== 'ні', esv: String(r[4]).trim() !== 'ні' }))
    .filter(f => f.name && f.group >= 1 && f.group <= 3);
}

function fopRates_(ss, year) {
  const sh = ss.getSheetByName(FOP_SHEET);
  if (!sh) return null;
  const v = sh.getRange(FOP_RATE_FIRST, 1, FOP_RATE_LAST - FOP_RATE_FIRST + 1, 12).getValues().filter(r => Number(r[0]) > 0);
  const row = v.find(r => Number(r[0]) === year) || v.sort((a, b) => b[0] - a[0])[0];
  if (!row) return null;
  return { ep1: Number(row[3]), ep2: Number(row[4]), ep3: Number(row[5]), esv: Number(row[6]), vz12: Number(row[7]), vz3: Number(row[8]),
    limit: [0, Number(row[9]), Number(row[10]), Number(row[11])] };
}

/** Чиста функція: дохід ФОП за період із журналу (факти «Дохід ФОП» цього учасника; якщо ФОП один: будь-чиї). */
function fopIncome_(rows, name, single, from, toExcl) {
  return round2_(rows.filter(o => o.c === CAT_FOP_INCOME && Number(o.m) === 0 && !isPlan_(o.e) && o.e !== STATUS_DRAFT && o.key >= from && o.key < toExcl &&
    (single || o.g === name)).reduce((s, o) => s + (Number(o.o) || Number(o.b) || 0), 0));
}

/**
 * Чиста функція: які податкові платежі мають стояти в журналі як плани від today до horizon.
 * rates: ставки або функція рік → ставки (версія 0.6.0: кожен період за ставками свого року). → [{ key (коментар), date, amount, cat, who }]
 */
function fopWanted_(fops, rates, rows, today, horizon, closed) {
  const out = [], single = fops.length <= 1, of = y => (typeof rates === 'function' ? rates(y) : rates);
  const add = (f, what, period, date, amount, cat) => {
    if (date < today || date > horizon || !(amount > 0.005)) return;
    const key = FOP_TAG + f.name + ': ' + what + ' за ' + period;
    if (closed && closed[f.name + '|' + period]) return;
    const paid = rows.some(o => o.c === cat && Number(o.m) === 0 && !isPlan_(o.e) && (single || o.g === f.name) &&
      o.key >= addDays_(date, -35) && o.key <= addDays_(date, 10) && Number(o.b) >= amount * 0.9 - 0.005);
    if (!paid) out.push({ key: key, date: date, amount: round2_(amount), cat: cat, who: single ? '' : f.name });
  };
  const y0 = Number(today.slice(0, 4));
  fops.forEach(f => {
    for (let y = y0 - 1; y <= y0 + 1; y++) for (let q = 1; q <= 4; q++) {
      const rt = of(y);
      if (!rt) continue;
      const qs = y + '-' + pad2_((q - 1) * 3 + 1) + '-01', qe = addDays_(lastDayOf_(y + '-' + pad2_(q * 3)), 1), period = QN[q - 1] + ' кв. ' + y;
      const esvDue = qe.slice(0, 7) + '-20';
      if (f.esv) add(f, 'ЄСВ', period, esvDue, 3 * rt.esv, CAT_TAX.esv);
      if (f.group === 3) {
        const due = addDays_(qe, 49), inc = fopIncome_(rows, f.name, single, qs, qe);
        add(f, 'ЄП', period, due, inc * (f.own === null ? rt.ep3 : f.own) / 100, CAT_TAX.ep);
        if (f.vz) add(f, 'ВЗ', period, due, inc * rt.vz3 / 100, CAT_TAX.vz);
      } else {
        for (let k = 0; k < 3; k++) {
          const ym = y + '-' + pad2_((q - 1) * 3 + 1 + k), mname = MONTHS_UA[Number(ym.slice(5)) - 1] + ' ' + y;
          add(f, 'ЄП', mname, ym + '-20', f.own === null ? (f.group === 1 ? rt.ep1 : rt.ep2) : f.own, CAT_TAX.ep);
          if (f.vz) add(f, 'ВЗ', mname, ym + '-20', rt.vz12, CAT_TAX.vz);
        }
      }
    }
  });
  return out;
}

/** Закриті вручну квартали («✅») усіх років: { 'Ім'я|I кв. 2026': true }. Рік на аркуші з клітинок, решта із запам'ятованого (fopYearSync_). */
function fopClosed_(ss) {
  const sh = ss.getSheetByName(FOP_SHEET), out = {};
  if (!sh) return out;
  const y = Number(sh.getRange(FOP_YEAR).getValue()) || 0, saved = jsonProp_(PropertiesService.getDocumentProperties(), 'fop_marks') || {};
  Object.keys(saved).filter(k => Number(k) !== y).forEach(k => Object.keys(saved[k]).forEach(id => { if (saved[k][id][1] === '✅') out[id + ' ' + k] = true; }));
  sh.getRange(FOP_Q_FIRST, 1, FOP_Q_N, 11).getValues().forEach(r => { if (String(r[0]).trim() && String(r[10]).trim() === '✅') out[String(r[0]).trim() + '|' + String(r[1]).trim() + ' ' + y] = true; });
  return out;
}

/* ---------- рік на аркуші (версія 0.6.0) ---------- */

const FOP_Q_N = 20;                                       // 5 ФОП × 4 квартали
function fopNames_(sh) { return sh.getRange(FOP_FIRST, 1, FOP_LAST - FOP_FIRST + 1, 1).getValues().map(r => String(r[0]).trim()); }

/** Рік, який має бути на аркуші сам: новий після строків IV кварталу попереднього (FOP_YEAR_SWITCH) або одразу, якщо облік почато вже в новому році. */
function fopYearDue_(ss, today) {
  const now = Number(today.slice(0, 4)), set = ss.getSheetByName(SETTINGS_SHEET);
  const start = set ? dateKey_(set.getRange(SET.start).getValue(), ss.getSpreadsheetTimeZone()) : '';
  return today >= now + FOP_YEAR_SWITCH || start >= now + '-01-01' ? now : now - 1;
}

/**
 * Рік у B20 змінився (ви чи скрипт): «Сплачено вручну» і «✅» року, що був, запам'ятовуються (властивість fop_marks), нового повертаються в клітинки.
 * Сам рік переходить раз (властивість fop_auto): повернете старий, щоб подивитись, скрипт його не змінить. → рік, на який перейшли, або null
 */
function fopYearSync_(ss) {
  const sh = ss.getSheetByName(FOP_SHEET);
  if (!sh) return null;
  const dp = PropertiesService.getDocumentProperties(), due = fopYearDue_(ss, todayKey_(ss)), on = Number(sh.getRange(FOP_YEAR).getValue()) || 0;
  const seen = Number(dp.getProperty('fop_seen') || 0) || on, auto = Number(dp.getProperty('fop_auto') || 0);
  const y = on < due && auto < due ? due : on;
  if (auto < due) dp.setProperty('fop_auto', String(due));
  if (y !== on) sh.getRange(FOP_YEAR).setValue(y);
  if (Number(dp.getProperty('fop_seen') || 0) !== y && y) dp.setProperty('fop_seen', String(y));
  if (!y || seen === y) return null;
  const rg = sh.getRange(FOP_Q_FIRST, 10, FOP_Q_N, 2), cur = rg.getValues(), saved = jsonProp_(dp, 'fop_marks') || {}, was = {}, names = fopNames_(sh);
  const id = i => names[Math.floor(i / 4)] + '|' + QN[i % 4] + ' кв.';
  cur.forEach((r, i) => { if (names[Math.floor(i / 4)] && (!blank_(r[0]) || !blank_(r[1]))) was[id(i)] = [r[0], String(r[1]).trim()]; });
  if (Object.keys(was).length) saved[seen] = was; else delete saved[seen];
  const next = saved[y] || {};
  rg.setValues(cur.map((r, i) => (names[Math.floor(i / 4)] && next[id(i)]) || ['', '']));
  dp.setProperty('fop_marks', JSON.stringify(saved));
  return y;
}

/** Правка на «ФОП»: рік у B20 одразу міняє позначки кварталів; група, ставка чи «✅»: плани оновляться за 15 хв, а не завтра. */
function fopEdit_(e) {
  const r = e.range, y = r.getSheet().getRange(FOP_YEAR);
  if (r.getRow() <= y.getRow() && r.getLastRow() >= y.getRow() && r.getColumn() <= y.getColumn() && r.getLastColumn() >= y.getColumn()) fopYearSync_(r.getSheet().getParent());
  PropertiesService.getDocumentProperties().deleteProperty('fop_day');
}

/** Рядки ставок, яких на аркуші ще немає (ваші рядки й ваші ставки не змінюються; вільного рядка немає: нічого). → [роки, що додано] */
function fopRatesAdd_(ss) {
  const sh = ss.getSheetByName(FOP_SHEET), added = [];
  if (!sh) return added;
  const n = FOP_RATE_LAST - FOP_RATE_FIRST + 1, v = sh.getRange(FOP_RATE_FIRST, 1, n, 1).getValues().map(r => Number(r[0]) || 0);
  FOP_RATES.forEach(row => {
    if (v.indexOf(row[0]) >= 0) return;
    const i = v.indexOf(0);
    if (i < 0) return;
    sh.getRange(FOP_RATE_FIRST + i, 1, 1, row.length).setValues([row]);
    v[i] = row[0]; added.push(row[0]);
  });
  return added;
}

/**
 * Плани з тегом у журналі (ФОП, борги): оновлює суми й дати своїх рядків («🔁 план регулярний», коментар «<тег>…»), додає нові,
 * прибирає зайві майбутні. Ваші рядки й «☑ план виконано» не чіпає. want: [{ key, date, amount, cat, who }]. drop (необов'язково): коментарі планів,
 * які прибрати навіть з минулою датою (місяць уже сплачено, правило вимкнено).
 * Версія 0.5.21 (B-16): ваш текст, дописаний до коментаря плану після « · », лишається (це той самий план). opt.keep (властивість документа,
 * «Регулярні»): ваші сума й дата плану лишаються, доки скрипт хоче для нього те саме, що й минулого разу; змінилось правило (чи частину сплачено):
 * план знову за ним. → { added, updated, removed, kept }
 */
function tagPlansSync_(ss, tag, want, rows, drop, opt) {
  const sh = ss.getSheetByName(JOURNAL), tz = ss.getSpreadsheetTimeZone(), st = { added: 0, updated: 0, removed: 0, kept: 0 };
  let dated = 0;
  if (!sh) return st;
  const today = todayKey_(ss), byKey = {};
  rows = rows || readJournal_(ss);
  want.forEach(w => { byKey[w.key] = w; });
  const D = k => Utilities.parseDate(k, tz, 'yyyy-MM-dd');
  rows.forEach(o => {                                              // версія 0.5.17: «☑ план виконано» (ваш чи скриптом) закриває свій план: без дубля, а зайвий дубль прибирається
    if (!isDone_(o.e) || o.d.indexOf(tag) !== 0 || !o.key) return;
    const w = byKey[o.d.split(' · ')[0]];
    if (w && Math.abs(dayDiff_(o.key, w.date)) <= 40) delete byKey[w.key];
  });
  const mine = rows.filter(o => (o.e === STATUS_REG || o.e === STATUS_WAIT) && o.d.indexOf(tag) === 0), got = new Map();   // «⏳ чекаємо» (0.9.0): плани «мені винні»
  mine.forEach(o => { const w = byKey[o.d]; if (w) { got.set(o, w); delete byKey[o.d]; } });
  mine.forEach(o => {                                              // версія 0.5.21 (B-16): з вашим текстом після « · »: той самий план (спершу рядки без нього)
    if (got.has(o) || doneParse_(o.d)) return;
    const p = o.d.split(' · ');
    for (let k = p.length - 1; k >= 1; k--) { const b = p.slice(0, k).join(' · '); if (byKey[b]) { got.set(o, byKey[b]); delete byKey[b]; return; } }
  });
  const dp = PropertiesService.getDocumentProperties(), keep = opt && opt.keep ? jsonProp_(dp, opt.keep) || {} : null, seen = {};
  const sig = w => w.date + '|' + round2_(w.amount), id = w => md5Short_(w.key).slice(0, 12);
  const gone = [];
  mine.forEach(o => {
    const w = got.get(o);
    if (!w) {
      if (doneParse_(o.d)) return;                                      // версія 0.5.20: рядок з «✓ факт …» (виконаний план) скрипт не прибирає ніколи
      if (o.key >= today || (drop && drop.some(k => o.d === k || o.d.indexOf(k + ' · ') === 0))) {
        sh.getRange(o.row, 1, 1, J_INPUT_N).setValues([['', '', '', '', '', '', '', '']]); sh.getRange(o.row, colNum_(JC.bankId), 1, J_MOVE_N).setValues([emptyBank_().concat(['', ''])]); st.removed++;
        if (!(tag === BUD_TAG && o.key < today)) gone.push(o);              // минулі тижні бюджету: звичайна річ, без запису
      }
      return;
    }
    const moved = o.key !== w.date || Math.abs(Number(o.b) - w.amount) >= 0.005, own = moved && !!keep && keep[id(w)] === sig(w);
    if (keep) seen[id(w)] = sig(w);
    if (own) st.kept++;                                                 // ви змінили суму чи дату, а скрипт хоче те саме, що й минулого разу: лишаємо ваше
    if ((moved && !own) || o.c !== w.cat || o.g !== (w.who || '')) {
      if (moved && !own) { sh.getRange(o.row, 1, 1, 3).setValues([[D(w.date), w.amount, w.cat]]); if (o.key !== w.date) dated++; }
      else if (o.c !== w.cat) sh.getRange(o.row, 3).setValue(w.cat);
      if (o.g !== (w.who || '')) sh.getRange(o.row, 7).setValue(w.who || '');
      st.updated++;
    }
  });
  if (gone.length) {                                                 // версія 0.5.20: кожен прибраний рядок журналу на «Банк», з причиною
    try {
      bankLogAdd_(ss, gone.map(o => ['', o.key, o.b, o.d, '', '', '', '', 'рядок журналу прибрано: ' + (o.key >= today ? 'план більше не потрібен (місяць уже сплачено, ' +
        'правило змінили чи вимкнули, або це дубль)' : 'минулий план без факту (правило вимкнули, борг закрили чи місяць сплачено)'), o.row, '']));
    } catch (e) { /* журнал «Банк»: не критично */ }
  }
  const add = Object.keys(byKey).map(k => byKey[k]);
  if (add.length) {
    let lastUsed = -1;
    rows.forEach((r, i) => { if (!r.blank || r.bank.some(x => x !== '' && x !== null) || (r.ord !== '' && r.ord !== null) || r.acct) lastUsed = i; });
    const fit = add.slice(0, Math.max(0, rows.length - lastUsed - 1));
    if (fit.length) sh.getRange(J_FIRST + lastUsed + 1, 1, fit.length, J_INPUT_N).setValues(fit.map(w => [D(w.date), w.amount, w.cat, w.key, w.wait ? STATUS_WAIT : STATUS_REG, '', w.who || '', '']));
    if (keep) fit.forEach(w => { seen[id(w)] = sig(w); });
    st.added = fit.length;
  }
  if (keep) { const v = JSON.stringify(seen); if (v !== dp.getProperty(opt.keep)) dp.setProperty(opt.keep, v); }
  if (st.added || st.removed || dated) sortCore_(ss);              // нові плани: угору, до майбутнього; нова дата (тиждень бюджету після півночі, версія 1.0.1, B-60): теж на своє місце
  return st;
}

/** Плани податків ФОП у журналі. Модуль «🧾 ФОП» вимкнено: лише прибрати майбутні. */
function fopPlansSync_(ss) {
  const st = { added: 0, updated: 0, removed: 0 };
  if (!ss.getSheetByName(JOURNAL) || !ss.getSheetByName(FOP_SHEET)) return st;
  try { fopYearSync_(ss); } catch (e) { /* рік: наступного запуску */ }
  const fops = modOn_('fop') ? fopList_(ss) : [], today = todayKey_(ss), rows = readJournal_(ss), memo = {};
  const rates = y => (memo[y] = memo[y] === undefined ? fopRates_(ss, y) : memo[y]);
  const want = fops.length ? fopWanted_(fops, rates, rows, today, lastDayOf_(addDays_(lastDayOf_(today.slice(0, 7)), 1).slice(0, 7)), fopClosed_(ss)) : [];
  const r = tagPlansSync_(ss, FOP_TAG, want, rows);
  PropertiesService.getDocumentProperties().setProperties({ fop_day: today, fop_t: String(Date.now()) });
  return r;
}

/** З mbsTick: раз на день або після правок. */
function fopIfDue_(ss) {
  if (!modOn_('fop') || !ss.getSheetByName(FOP_SHEET) || !fopList_(ss).length) return null;
  const dp = PropertiesService.getDocumentProperties();
  if (dp.getProperty('fop_day') === todayKey_(ss) && Number(dp.getProperty('lastEdit') || 0) < Number(dp.getProperty('fop_t') || 0)) return null;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return null;
  try { return fopPlansSync_(ss); } finally { lock.releaseLock(); }
}

/**
 * Версія 0.5.29 (B-68): рахунок ФОП на «Рахунках» є, модуль «ФОП» увімкнено, а на аркуші «ФОП» жодного ФОП з групою: податки не плануються й нагадувань
 * про строки немає. → null | { text (HTML, для «Стану» й ранку) }. Групу не вгадуємо й не вписуємо: її знаєте лише ви; за платежами ЄП, більшими за
 * місячний максимум 2 групи, підказуємо «схоже на 3 групу».
 */
const FOP_ASK_DAYS = 7;                                   // нагадування вранці: одразу й далі раз на стільки днів
function fopNeedGroup_(ss, rows) {
  if (!modOn_('fop') || !ss.getSheetByName(ACC_SHEET) || fopList_(ss).length || !accList_(ss).some(a => a.kind === K_FOP)) return null;
  let third = false;
  try {
    const today = todayKey_(ss), rates = fopRates_(ss, Number(today.slice(0, 4))), from = addDays_(today, -400);
    third = !!rates && (rows || []).some(o => o.c === 'Єдиний податок' && !isPlan_(o.e) && !isDone_(o.e) && o.key >= from && Number(o.b) > rates.ep2 * 1.05);
  } catch (e) { /* без підказки про групу */ }
  return { text: 'Рахунок ФОП підключено, а групу не вказано: податки (ЄП, військовий збір, ЄСВ) і їхні строки не плануються. Вкажіть групу: «🚀 Підключення», крок 1, ' +
    'або аркуш «' + FOP_SHEET + '», колонка «Група».' + (third ? ' За вашими платежами єдиного податку схоже на 3 групу.' : '') };
}

/** Для ранкового підсумку: ліміт доходу (тривога, коли поріг зріс: 80 → 90 → 100 %) і податки за 5 днів, за день і в день строку. */
function fopMorning_(m) {
  if (!modOn_('fop')) return;
  const fops = fopList_(m.ss);
  if (!fops.length) {                                     // версія 0.5.29 (B-68): групи ще немає: нагадуємо одразу й далі раз на тиждень
    const need = fopNeedGroup_(m.ss, m.rows), last = m.dp.getProperty('fop_ask') || '';
    if (need && (!last || dayDiff_(m.today, last) >= FOP_ASK_DAYS || dayDiff_(m.today, last) < 0)) {
      m.alerts.push('🧾 <b>ФОП без групи</b>: ' + need.text);
      if (!m.opts.test) m.dp.setProperty('fop_ask', m.today);
    }
    return;
  }
  const rates = fopRates_(m.ss, Number(m.today.slice(0, 4)));
  if (!rates) return;
  const single = fops.length <= 1, y = m.today.slice(0, 4);
  fops.forEach(f => {
    const inc = fopIncome_(m.rows, f.name, single, y + '-01-01', (Number(y) + 1) + '-01-01'), lim = rates.limit[f.group], used = lim ? inc / lim : 0;
    const lvl = used >= 1 ? 100 : used >= 0.9 ? 90 : used >= 0.8 ? 80 : 0, k = 'fop_lvl:' + f.name + ':' + y, was = Number(m.dp.getProperty(k) || 0);
    if (lvl > was) {
      m.alerts.push((lvl >= 100 ? '⛔' : '⚠️') + ' <b>ФОП ' + esc_(f.name) + '</b>: дохід з початку року ' + money0_(inc) + ', це ' + Math.round(used * 100) + ' % ліміту ' +
        f.group + ' групи (' + money0_(lim) + ').' + (lvl >= 100 ? ' Перевищення: зверніться до бухгалтера щодо переходу.' : ''));
      if (!m.opts.test) m.dp.setProperty(k, String(lvl));
    }
  });
  m.rows.filter(o => isPlan_(o.e) && o.d.indexOf(FOP_TAG) === 0).forEach(o => {
    const left = dayDiff_(o.key, m.today);
    if (left === 5 || left === 1 || left === 0) m.alerts.push('🧾 <b>' + esc_(o.d.slice(FOP_TAG.length)) + '</b>: ' + money0_(o.b) + ', строк ' + dd_(o.key) + ' (' +
      (left === 0 ? 'сьогодні' : 'через ' + left + (left === 1 ? ' день' : ' днів')) + ').');
  });
}
