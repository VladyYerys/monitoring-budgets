/** 49_Savings.gs: «💰 Накопичення» на «Регулярних» під лімітами: свої банки Mono, депозит та інше окремо від «моїх» (версія 0.5.21, B-10). */

/*
 * Як ліміти, тільки навпаки: скільки грошей відкладено, де і скільки додалось за місяць. Рядки 17…30 праворуч (W…AC):
 *   W назва · X де («банка Mono», «депозит», «інше», «не вести») · Y скільки зараз · Z ціль · AA за цей місяць (формула з журналу)
 *   · AB стан (формула: прогрес до цілі, коли оновлено) · AC оновлено (пише скрипт для банок Mono).
 * Банки Mono: кожен імпорт бере з Mono (client-info) список ваших банок, залишок і ціль; нова банка з'являється сама в першому вільному рядку,
 * закрита стає 0. Рядок не потрібен: «не вести» в X (видалите рядок: з наступним імпортом він повернеться). Депозит та інше: назву й суму
 * вписуєте ви; рядок «Депозит» додається сам, коли в журналі з'являється «Поповнення депозиту».
 * «За цей місяць» = поповнення мінус зняття з журналу: рядки типу «Заощадження» чи «Резерв», у коментарі яких є назва банки
 * (для депозиту: слово «депозит»), з 1-го по останнє число поточного місяця.
 * У журналі накопичення не витрата: поповнення своєї банки йде в «Заощадження» (чи в план накопичень поруч, як «Заплати собі»),
 * зняття мінусом, гроші повертаються в «мої» (29_Bank.gs, saveOwn_).
 */
const RS = { name: 'W', where: 'X', now: 'Y', goal: 'Z', month: 'AA', state: 'AB', upd: 'AC' };
const SAV_HEAD = 16, SAV_FIRST = 17, SAV_LAST = 30, SAV_TOTAL = 31;
const SAV_COLS = ['💰 Накопичення (назва)', 'Де', 'Є зараз, ₴', 'Ціль, ₴', 'За цей місяць, ₴', 'Стан', 'Оновлено'];
const SAV_JAR = 'банка Mono', SAV_DEP = 'депозит', SAV_OTHER = 'інше', SAV_OFF = 'не вести', SAV_DEP_NAME = 'Депозит';
const SAV_WHERE = [SAV_JAR, SAV_DEP, SAV_OTHER, SAV_OFF];
const SAV_MINE_PROP = 'mono_jars_mine';
const SAV_NOTE = 'Накопичення окремо від «моїх»: банки Mono (назву, скільки зараз і ціль пише скрипт при кожному імпорті), депозит та інше ' +
  '(назву й суму вписуєте ви). Банка не потрібна: «' + SAV_OFF + '» у колонці «Де». «За цей місяць»: поповнення мінус зняття з журналу ' +
  '(рядки «Заощадження» чи «Резерв» з назвою банки в коментарі; депозит: зі словом «депозит»). У журналі поповнення своєї банки йде ' +
  'в «Заощадження» чи в план накопичень поруч (як «Заплати собі»), зняття мінусом: гроші повертаються в «мої».';

/** Скільки валюти у валютних банках: { ключ банки: { cur, v } }. mine: усі банки того, хто імпортує (банки інших учасників не чіпаємо). Немає жодної: властивості немає. */
function savFxKeep_(list, mine) {
  const dp = PropertiesService.getDocumentProperties(), was = dp.getProperty(SAV_FX_PROP), o = jsonProp_(dp, SAV_FX_PROP) || {};
  mine.forEach(k => { delete o[k]; });
  list.forEach(x => { o[x[0]] = x[1]; });
  const s = JSON.stringify(o);
  if (!Object.keys(o).length) { if (was) dp.deleteProperty(SAV_FX_PROP); } else if (was !== s) dp.setProperty(SAV_FX_PROP, s);
}

/** «💰 Накопичення» вже на місці? */
function savingsOk_(sh) { return !!sh && sh.getMaxColumns() >= colNum_(RS.upd) && String(sh.getRange(SAV_HEAD, colNum_(RS.name)).getValue()) === SAV_COLS[0]; }

/** Формули рядка r: за цей місяць (AA), стан (AB). */
function savingsF_(r) {
  const J = c => J_RANGE(c), W = RS.name + r, X = RS.where + r, Y = RS.now + r, Z = RS.goal + r, AC = RS.upd + r;
  const pat = 'IF(' + X + '="' + SAV_DEP + '","*депозит*","*"&SUBSTITUTE(SUBSTITUTE(SUBSTITUTE(' + W + ',"~","~~"),"*","~*"),"?","~?")&"*")';
  const sum = t => 'SUMIFS(' + J(JC.sum) + ',' + J(JC.note) + ',' + pat + ',' + J(JC.type) + ',"' + t + '",' + J(JC.state) + ',"<>1",' + J(JC.state) + ',"<>3",' +
    J(JC.date) + ',">="&(EOMONTH(TODAY(),-1)+1),' + J(JC.date) + ',"<="&EOMONTH(TODAY(),0))';
  const share = 'MIN(1,MAX(0,N(' + Y + '))/N(' + Z + '))';
  const bar = 'REPT("▰",ROUND(' + share + '*10,0))&REPT("▱",10-ROUND(' + share + '*10,0))&" "&TEXT(' + share + ',"0%")&" цілі"';
  return [['=IF(OR(' + W + '="",' + X + '="' + SAV_OFF + '"),"",' + sum(T_SAVE) + '+' + sum(T_RESERVE) + ')',
    '=IF(' + W + '="","",IF(' + X + '="' + SAV_OFF + '","не ведеться",IF(AND(' + Y + '="",' + X + '<>"' + SAV_JAR + '"),"впишіть, скільки зараз (' + RS.now + ')",' +
      'IF(N(' + Z + ')>0,' + bar + ',"")&IF(' + AC + '<>"",IF(N(' + Z + ')>0," · ","")&"оновлено "&TEXT(' + AC + ',"dd.mm"),""))))']];
}

/** Блок «💰 Накопичення» (W16…AC31): заголовки, формули, «Разом», список «Де», формати. Ваші назви й суми не чіпає. */
function savingsBuild_(sh) {
  const c0 = colNum_(RS.name), n = SAV_LAST - SAV_FIRST + 1;
  ensureSize_(sh, Math.max(REG_LAST, SAV_TOTAL), colNum_(RH.last));
  sh.getRange(SAV_HEAD, c0, 1, SAV_COLS.length).setValues([SAV_COLS]).setFontWeight('bold').setWrap(true)
    .setBackground(HDR_HEAD_BG).setFontColor(HDR_HEAD_FG).setHorizontalAlignment('center').setVerticalAlignment('middle');
  sh.getRange(SAV_HEAD, c0).setNote(SAV_NOTE);
  for (let r = SAV_FIRST; r <= SAV_LAST; r++) setF_(sh.getRange(r, colNum_(RS.month), 1, 2), savingsF_(r));
  const rr = c => RS[c] + SAV_FIRST + ':' + RS[c] + SAV_LAST;
  sh.getRange(SAV_TOTAL, c0).setValue('Разом').setFontWeight('bold');
  setF_(sh.getRange(SAV_TOTAL, colNum_(RS.now), 1, 3), [['=SUMIFS(' + rr('now') + ',' + rr('where') + ',"<>' + SAV_OFF + '")',
    '=SUMIFS(' + rr('goal') + ',' + rr('where') + ',"<>' + SAV_OFF + '")', '=SUM(' + rr('month') + ')']]);
  sh.getRange(SAV_TOTAL, c0, 1, SAV_COLS.length).setFontWeight('bold').setBackground('#f1f3f4');
  sh.getRange(rr('where')).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(SAV_WHERE).setAllowInvalid(true).build());
  sh.getRange(SAV_FIRST, colNum_(RS.now), n + 1, 3).setNumberFormat('#,##0');
  sh.getRange(SAV_FIRST, colNum_(RS.now), n, 2).setBackground('#fff2cc');
  sh.getRange(rr('upd')).setNumberFormat('dd.mm.yyyy hh:mm');
  sh.getRange(SAV_FIRST, colNum_(RS.state), n, 1).setWrap(true).setFontColor('#3c4043');
  return sh;
}

/** Рядки блоку: [{ i, row, name, where, now, goal }]. Немає блоку: []. */
function savingsRows_(ss) {
  const sh = ss.getSheetByName(REG_SHEET);
  if (!sh || !savingsOk_(sh)) return [];
  return sh.getRange(SAV_FIRST, colNum_(RS.name), SAV_LAST - SAV_FIRST + 1, 4).getValues().map((r, i) => ({ i: i, row: SAV_FIRST + i,
    name: String(r[0]).trim(), where: String(r[1]).trim(), now: r[2], goal: r[3] })).filter(x => x.name);
}

/**
 * Банки з Mono (client-info, jars; null: не чіпати) → рядки блоку: залишок і ціль (ціль з Mono, якщо є), «Оновлено»; нова банка в перший
 * вільний рядок; закрита (була в цього користувача минулого разу, тепер немає): 0. Банки в доларах і євро (версія 0.7.0): у гривні за курсом Mono,
 * а скільки там валюти, пам'ятає властивість sav_fx (для цілі у валюті); курсу ще немає: пропускаємо. opt.dep: у журналі є депозит → рядок «Депозит»,
 * якщо рядка з «Де: депозит» ще немає. → { added: [назви], updated, closed: [назви], dep, full }
 */
function savingsSync_(ss, jars, opt) {
  const out = { added: [], updated: 0, closed: [], dep: false, full: false }, sh = ss.getSheetByName(REG_SHEET);
  if (!sh || !savingsOk_(sh)) return out;
  const n = SAV_LAST - SAV_FIRST + 1, c0 = colNum_(RS.name), v = sh.getRange(SAV_FIRST, c0, n, 4).getValues(), now = new Date();
  const where = r => String(r[1]).trim(), free = () => v.findIndex(r => !String(r[0]).trim() && !where(r));
  const curOf = j => Object.keys(GOAL_CUR_CODE).find(k => GOAL_CUR_CODE[k] === Number(j.currencyCode)) || '', all = Array.isArray(jars) ? jars.filter(j => j && jarKey_(j.title)) : null;
  const fx = all && all.some(curOf) ? fxSync_(todayKey_(ss)) : null, rateOf = j => (Number(j.currencyCode) === 980 ? 1 : curOf(j) && fx && fx[curOf(j)] ? fx[curOf(j)].buy : 0);
  const list = all ? all.filter(rateOf) : null;
  if (list) {
    const up = PropertiesService.getUserProperties(), keys = all.map(j => jarKey_(j.title));
    let moved = false;
    let prev = [];
    try { prev = JSON.parse(up.getProperty(SAV_MINE_PROP) || '[]') || []; } catch (e) { prev = []; }
    savFxKeep_(all.filter(curOf).map(j => [jarKey_(j.title), { cur: curOf(j), v: round2_(Number(j.balance) / 100) }]), prev.concat(keys));
    list.forEach(j => {
      const k = jarKey_(j.title);
      let i = v.findIndex(r => String(r[0]).trim() && jarKey_(r[0]) === k && [SAV_JAR, SAV_OFF].indexOf(where(r)) >= 0);
      if (i >= 0 && where(v[i]) === SAV_OFF) return;
      if (i < 0) {
        i = free();
        if (i < 0) { out.full = true; return; }
        v[i][0] = String(j.title).trim(); v[i][1] = SAV_JAR;
        sh.getRange(SAV_FIRST + i, c0, 1, 2).setValues([[v[i][0], SAV_JAR]]);
        out.added.push(v[i][0]);
      }
      const k1 = rateOf(j) / 100;
      if (Math.abs((Number(v[i][2]) || 0) - round2_(Number(j.balance) * k1)) >= 0.01) moved = true;
      const goal = Number(j.goal) > 0 ? round2_(Number(j.goal) * k1) : v[i][3];
      sh.getRange(SAV_FIRST + i, colNum_(RS.now), 1, 2).setValues([[round2_(Number(j.balance) * k1), goal === null || goal === undefined ? '' : goal]]);
      sh.getRange(SAV_FIRST + i, colNum_(RS.upd)).setValue(now);
      out.updated++;
    });
    v.forEach((r, i) => {
      const k = jarKey_(r[0]);
      if (where(r) !== SAV_JAR || !k || keys.indexOf(k) >= 0 || prev.indexOf(k) < 0 || Number(r[2]) === 0) return;
      sh.getRange(SAV_FIRST + i, colNum_(RS.now)).setValue(0);
      sh.getRange(SAV_FIRST + i, colNum_(RS.upd)).setValue(now);
      out.closed.push(String(r[0]).trim()); moved = true;
    });
    up.setProperty(SAV_MINE_PROP, JSON.stringify(keys.filter((k, i) => keys.indexOf(k) === i).slice(0, JARS_KEEP)));
    if (moved && ss.getSheetByName(GOAL_SHEET)) PropertiesService.getDocumentProperties().setProperty('goal_due', '1');   // «Уже є» й дата цілі: найближчий запуск
  }
  if (opt && opt.dep && !v.some(r => where(r) === SAV_DEP)) {
    const i = free();
    if (i >= 0) { sh.getRange(SAV_FIRST + i, c0, 1, 2).setValues([[SAV_DEP_NAME, SAV_DEP]]); v[i][0] = SAV_DEP_NAME; v[i][1] = SAV_DEP; out.dep = true; }
  }
  return out;
}
