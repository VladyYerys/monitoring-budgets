/** 58_Goals.gs: усі цілі разом: до трьох поруч з головною, у кожної частка й дата; звільнений платіж, незвичайний місяць, свята (версія 1.0.0); бачення й принципи (1.2.0). */

/*
 * На екрані одна головна ціль, а рухаються до чотирьох. Інші цілі стоять своїми блоками під головною на «🎯 Мої цілі»: що, скільки, частка вільних грошей,
 * що вже є (число чи банка). Головній лишається решта часток. Рахує їх той самий goalRun_: спершу мінус на картці, далі вільне ділиться за частками, а ціль,
 * яка зібралась, віддає свою частку іншим. Змінили частку: усі дати перерахувались.
 * У «П'яти хвилинах» (54_Five.gs) звідси три запитання:
 *   закрився платіж: кому віддати його гроші (міняє частки або щомісячне в запас);
 *   останній тиждень місяця: чим наступний не схожий на звичайний: відповіді стають разовими планами в «Журналі» й рухають дату цілі;
 *   листопад: скільки на свята: окремий бюджет на грудень на «Регулярних», тож подарунки не стають «непланованим».
 */

const GM_HEADS = ['Друга ціль', 'Третя ціль', 'Четверта ціль'], GM_HEADS_OLD = ['Друга мета', 'Третя мета', 'Четверта мета'], GM_LABELS = ['Скільки', 'Частка вільних, %', 'Уже є або банка'], GM_ADD = '➕ Ще одна ціль', GM_PROP = 'goal_more', GM_SHARE = 20;
const FREED_SAME = 'як і раніше, за частками', FREED_GOAL = 'на ціль', FREED_RES = 'у запас', FREED_MIN = 100;
const MON_DAYS = 8, MON_NONE = 'звичайний', MON_DONE = 'більше нічого', MON_IN = 'прийде більше грошей';
/** Чим місяць не схожий: відповідь → категорія плану. */
const MON_ASK = { 'подарунок чи свято': 'Подарунки', 'поїздка': 'Подорожі', 'лікар, ліки': 'Здоров\'я й аптека', 'ремонт, велика покупка': 'Дім і побут', 'прийде більше грошей': 'Інші надходження' };
const XMAS_NAME = 'Свята', XMAS_CAT = 'Подарунки';

/* ---------- моє бачення (версія 1.2.0) ---------- */

/*
 * Над цілями: яким ви бачите життя, одним реченням, що для вас важливо і до трьох принципів вашими словами. Бачення стоїть угорі вкладки. Принцип таблиця каже тоді, коли ви вирішуєте про нову
 * розстрочку чи кредит (форма «Додати», 57_Pay.gs), а по понеділках у підписі ранкової картинки по черзі з «Навіщо» (goalCap_). Нічого не вписано: нічого не змінюється.
 */
const VIS_HEAD = 'Моє бачення', VIS_KEYS = ['vis', 'val', 'p0', 'p1', 'p2'], VIS_LABELS = { vis: 'Яким бачу життя', val: 'Що для мене важливо', p0: 'Мій принцип', p1: 'Ще принцип', p2: 'І ще один' }, VIS_MAX = 120;
const VIS_NOTES = { vis: 'Одним реченням: як ви живете, коли дійшли. Наприклад: «Свій дім і робота без поспіху».', val: 'Ваші цінності. Наприклад: «сім\'я, здоров\'я, свобода».', p0: 'Правило, за яким ви вирішуєте про гроші. Наприклад: «Нову розстрочку беру, коли закрию дві старі».' };
const VIS_SAY = 'Принцип нагадаю, коли додаватимете нову розстрочку чи кредит, а по понеділках поруч із датою.', VIS_DEBT_RE = /частин|розстроч|кредит|борг|позик/i;

/** Чиста функція: клітинки блоку → { vis, val, rules: [принципи] } */
function visRead_(c) { const t = c.map(x => String(x === null || x === undefined ? '' : x).replace(/\s+/g, ' ').trim().slice(0, VIS_MAX)); return { vis: t[0], val: t[1], rules: t.slice(2).filter(Boolean) }; }
/** Чиста функція: принцип для рішення про борг: той, що про борги, інакше перший. '' : не вписано */
function visRule_(rules) { return (rules || []).find(x => VIS_DEBT_RE.test(x)) || (rules || [])[0] || ''; }
/** Чиста функція: що нагадати цього тижня вашими словами: навіщо, бачення, важливе чи принцип, по колу. '' : нічого не вписано */
function visSay_(g, today) { const l = [String(g.why || '').slice(0, VIS_MAX), g.vis, g.val].concat(g.rules || []).filter(Boolean); return l.length ? l[Math.floor(dayDiff_(today, '2024-01-01') / 7) % l.length] : ''; }
function visKeep_(v) { const out = {}; VIS_KEYS.forEach(k => { const r = v.find(x => String(x[0]) === VIS_LABELS[k]); if (r && r[1] !== '') out[k] = r[1]; }); return out; }
function buildVision_(sh) {
  sh.getRange(GL.visHead, 1, 1, 2).setValues([[VIS_HEAD, 'моїми словами']]).setFontWeight('bold').setBackground(HDR_HEAD_BG).setFontColor(HDR_HEAD_FG);
  VIS_KEYS.forEach(k => { const c = sh.getRange(GL[k], 1).setValue(VIS_LABELS[k]).setFontWeight('bold'); if (VIS_NOTES[k]) c.setNote(VIS_NOTES[k]); });
  sh.getRange(GL.vis, 2, VIS_KEYS.length, 1).setBackground('#fff2cc').setHorizontalAlignment('left').setWrap(true).setNumberFormat('@');
  sh.getRange(GL.visSay, 1, 1, 2).merge().setWrap(true).setFontColor('#5f6368').setVerticalAlignment('middle');
  sh.getRange(GL.visSay, 1).setValue(VIS_SAY); sh.setRowHeight(GL.visSay, 10 + 18 * Math.ceil(VIS_SAY.length / 52));
}

/* ---------- цілі ---------- */

/** Блоки інших цілей. → { list: [{ i, name, sum, cur, share (0…1), jar, typed, have (у валюті цілі; null: немає курсу), rest (₴) }] вписані, open: скільки блоків показано, over: частки разом понад 100 % } */
function goalMore_(ss, today) {
  const sh = ss.getSheetByName(GOAL_SHEET), out = { list: [], open: 0, over: false };
  if (!sh || !goalLaid_(sh)) return out;
  const v = sh.getRange(GL.m0, 2, GM_N * 5, 1).getValues().map(r => r[0]), dp = PropertiesService.getDocumentProperties();
  const used = Array.from({ length: GM_N }, (x, i) => goalBlock_(v.slice(i * 5, i * 5 + 4), i)).filter(x => x.name || x.sum);
  out.open = Math.min(GM_N, Math.max(Number(dp.getProperty(GM_PROP) || 0), used.length ? used[used.length - 1].i + 1 : 0));
  if (!used.length) return out;
  const own = jsonProp_(dp, SAV_FX_PROP), fx = used.some(x => x.cur !== '₴' || x.typedCur !== '₴') ? fxSync_(today) : null, sav = used.some(x => x.jar) ? savingsRows_(ss) : [], rate = c => (c === '₴' ? 1 : fx && fx[c] ? fx[c].sell : 0);
  out.list = used.map(x => {
    const r = rate(x.cur), known = r > 0 && (x.jar || rate(x.typedCur) > 0), y = x.typedCur === x.cur || !known ? x : Object.assign({}, x, { typed: round2_(x.typed * rate(x.typedCur) / r) }), have = known ? goalHave_(y, sav, own, fx) : null;
    return Object.assign(x, { have: have, rest: x.sum && have !== null ? round2_(Math.max(0, x.sum - have) * r) : 0 });
  });
  const all = goalRunners_(out.list).reduce((a, x) => a + x.share, 0);
  out.over = all > 1 + 1e-9;                                              // разом понад 100 %: стискаємо, головній тоді нічого не лишається
  if (out.over) out.list.forEach(x => { x.share = x.share / all; });
  return out;
}
/** Чиста функція: чотири клітинки блоку [назва, скільки, частка, є або банка] → ціль. */
function goalBlock_(c, i) {
  const s = goalSum_(c[1]), h = goalSum_(c[3]), have = String(c[3] === null || c[3] === undefined ? '' : c[3]).trim(), num = typeof c[3] === 'number' || /^[\d\s.,\u00a0]+(тис|млн|к|₴|\$|€|грн)?\.?$/i.test(have);
  return { i: i, name: String(c[0] === null || c[0] === undefined ? '' : c[0]).trim(), sum: s.v, cur: s.cur || '₴', share: Math.max(0, Math.min(100, Number(String(c[2]).replace('%', '').replace(',', '.')) || 0)) / 100, jar: num ? '' : have, typed: num ? h.v || 0 : 0, typedCur: num && h.cur ? h.cur : s.cur || '₴' };
}
/** Чиста функція: з інших цілей лише ті, що збираються: є скільки, є частка і ще не зібрано. Порядок той самий, що в goalRun_ (dates[1…]). */
function goalRunners_(more) { return (more || []).filter(x => x.rest > 0 && x.share > 0); }

/** Чиста функція: усі цілі разом: [{ i (−1: головна), name, share, date, done }]. Інших цілей немає: []. */
function goalAllState_(f, g, have, run) {
  const more = (f.more || []).filter(x => x.sum), on = goalRunners_(more);
  if (!more.length) return [];
  return [{ i: -1, name: g.name || 'Головна ціль', share: Math.max(0, 1 - on.reduce((a, x) => a + x.share, 0)), date: run.dates[0] || '', done: !!g.sum && have !== null && have >= g.sum }].concat(more.map(x => {
    const k = on.indexOf(x);
    return { i: x.i, name: x.name || GM_HEADS[x.i], share: k < 0 ? 0 : x.share, date: k < 0 ? '' : run.dates[k + 1] || '', done: x.have !== null && x.have >= x.sum };
  }));
}

/** Чиста функція: рядок стану цілі. x: з goalMore_, date: коли, d: сьогодні, over: частки понад 100 %, dup: ця банка вже в іншої цілі */
function moreText_(x, date, d, over, dup) {
  if (!x || (!x.name && !x.sum)) return 'Впишіть, що й скільки. Частка: скільки з вільних грошей щомісяця йде сюди.';
  if (!x.sum) return 'Впишіть, скільки потрібно.';
  if (x.have === null) return 'Чекаю курс валюти.';
  if (dup) return '⚠️ Ця банка вже в іншої цілі: гроші рахуються двічі. Оберіть окрему.';
  const p = Math.min(100, Math.floor(x.have / x.sum * 100 + 1e-9)), k = Math.round(p / 10), bar = '▰'.repeat(k) + '▱'.repeat(10 - k) + ' ' + p + ' % · є ' + goalMoney_(x.have, x.cur) + ' з ' + goalMoney_(x.sum, x.cur) + '\n';
  if (x.have >= x.sum) return bar + 'Зібрано! 🎉 Частка йде іншим.';
  if (!(x.share > 0)) return bar + 'Впишіть частку, і буде дата.';
  return bar + (!date ? 'Дати поки немає: спершу плюс' : ymDiff_(date.slice(0, 7), d.slice(0, 7)) > GOAL_FAR ? 'Понад десять років' : tgpCap1_(ymName_(date.slice(0, 7)))) + (over ? ' · частки разом понад 100 %' : '');
}

/** Чиста функція: інші цілі одним рядком для п'ятниці: «Поруч: Відпочинок, липень 2027; Подушка, зібрано». '' : головна одна */
function goalAllText_(all, d) {
  const l = (all || []).slice(1).filter(x => x.done || x.date);
  return l.length ? 'Поруч: ' + l.map(x => x.name + (x.done ? ': зібрано' : ymDiff_(x.date.slice(0, 7), d.slice(0, 7)) > GOAL_FAR ? ': понад десять років' : ': ' + ymName_(x.date.slice(0, 7)))).join('; ') + '.' : '';
}

/* ---------- разове ---------- */

/**
 * Чиста функція: разові плани наступних місяців (ваші «план» у «Журналі», без тегів). Цього місяця вони вже в прогнозі картки. room: { категорія: бюджет «Довідника», ще не
 * розписаний }: у його межах разове нічого не додає. → { list: [{ ym, sum: + надходження, − витрата }], by: { 'місяць|категорія': ₴ витрат } }
 */
function goalOnes_(rows, today, room) {
  const end = lastDayOf_(today.slice(0, 7)), by = {}, m = {}, add = (ym, v) => { m[ym] = round2_((m[ym] || 0) + v); };
  (rows || []).forEach(o => {
    if (o.blank || !o.key || o.key <= end || Number(o.m) !== 1 || /^\[/.test(o.d) || o.kind === K_FOP || !(Number(o.b) > 0) || [T_SAVE, T_RESERVE].indexOf(o.i) >= 0 || o.c === CAT_WORK_OUT || o.c === CAT_OWN_MOVE) return;
    const ym = o.key.slice(0, 7), k = ym + '|' + o.c;
    if (TYPES_IN.indexOf(o.i) >= 0) add(ym, Number(o.b)); else by[k] = round2_((by[k] || 0) + Number(o.b));
  });
  Object.keys(by).forEach(k => add(k.slice(0, 7), -Math.max(0, by[k] - ((room || {})[k.slice(8)] || 0))));
  return { by: by, list: Object.keys(m).sort().filter(k => Math.abs(m[k]) > 0.5).map(k => ({ ym: k, sum: m[k] })) };
}
/** Чиста функція: на скільки зміниться рахунок дати, якщо цього місяця витратити sum (мінус: не витратити): лише те, чого не вистачить на картці; решта місяця в дату й так не йде. */
function goalNow_(f, sum) { return f.end === null || f.end === undefined ? -sum : round2_(Math.min(0, f.end - sum) - Math.min(0, f.end)); }
/** Чиста функція: що змінить разова витрата sum (мінус: її не буде) дня key: параметр what для goalRun_. */
function goalOne_(f, key, cat, sum) {
  const ym = key.slice(0, 7), was = (f.onesBy || {})[ym + '|' + cat] || 0, room = (f.room || {})[cat] || 0;
  return ym <= f.today.slice(0, 7) ? { once: goalNow_(f, sum) } : { ones: [{ ym: ym, sum: sum < 0 ? -sum : round2_(Math.max(0, was - room) - Math.max(0, was + sum - room)) }] };
}

/* ---------- аркуш ---------- */

/** Будова блоків. */
function buildMore_(ss, sh) {
  const reg = ss.getSheetByName(REG_SHEET), V = () => SpreadsheetApp.newDataValidation();
  for (let i = 0; i < GM_N; i++) {
    const r = GL['m' + i];
    sh.getRange(r, 1, 4, 1).setValues([[GM_HEADS[i]]].concat(GM_LABELS.map(x => [x]))).setFontWeight('bold');
    sh.getRange(r, 1, 1, 2).setBorder(true, null, null, null, null, null);
    sh.getRange(r, 2, 4, 1).setBackground('#fff2cc').setHorizontalAlignment('left').setWrap(true);
    sh.getRange(r + 1, 2, 3, 1).setNumberFormat('#,##0');
    if (reg && savingsOk_(reg)) sh.getRange(r + 3, 2).setDataValidation(V().requireValueInRange(reg.getRange(RS.name + SAV_FIRST + ':' + RS.name + SAV_LAST)).setAllowInvalid(true).build());
    sh.getRange(r + 4, 1, 1, 2).merge().setWrap(true).setFontColor('#5f6368').setVerticalAlignment('middle');
  }
  sh.getRange(GL.m0 + 1, 1).setNote('Можна з валютою: «3 000 $».');
  sh.getRange(GL.m0 + 2, 1).setNote('Скільки з вільних грошей щомісяця йде на цю ціль. Головній лишається решта. Змінили: усі дати перерахувались.');
  sh.getRange(GL.moreAdd, 1).setDataValidation(V().requireCheckbox().build()).setHorizontalAlignment('center').setBackground('#e6f4ea').setValue(false);
  sh.getRange(GL.moreAdd, 2).setValue(GM_ADD);
  goalRowsShow_(sh, 'more', GL.m0, Math.min(GM_N, Number(PropertiesService.getDocumentProperties().getProperty(GM_PROP) || 0)) * 5, GM_N * 5);
}
/** Вписане в блоках (goalKeep_): за заголовком «Друга ціль» і далі. → [[4 значення] або null] */
function moreKeep_(v) { return GM_HEADS.map((h, n) => { const i = v.findIndex(x => String(x[0]) === h || String(x[0]) === GM_HEADS_OLD[n]); return i < 0 || String((v[i + 1] || [])[0]) !== GM_LABELS[0] ? null : [0, 1, 2, 3].map(k => v[i + k][1]); }); }
function morePut_(sh, keep) {
  keep.forEach((x, i) => (x || []).forEach((y, k) => {
    if (y === '') return;
    const c = sh.getRange(GL['m' + i] + k, 2), dv = c.getDataValidation();
    if (dv) c.clearDataValidations();
    try { c.setValue(y); } finally { if (dv) c.setDataValidation(dv); }
  }));
}

/** Показати блоки й дати (goalSync_). */
function moreDraw_(sh, more, s) {
  for (let i = 0; i < more.open; i++) {
    const x = more.list.find(y => y.i === i), at = (s.all || []).find(y => y.i === i), dup = !!x && !!x.jar && [s.jar].concat(more.list.filter(y => y.i < i).map(y => y.jar)).some(n => n && jarKey_(n) === jarKey_(x.jar));
    const t = nbsp_(moreText_(x, at ? at.date : '', s.d, more.over, dup)), c = sh.getRange(GL['m' + i] + 4, 1);
    if (String(c.getValue()) !== t) { c.setValue(t); sh.setRowHeight(GL['m' + i] + 4, 14 + 18 * t.split('\n').reduce((a, l) => a + Math.max(1, Math.ceil(l.length / 54)), 0)); }
  }
  goalRowsShow_(sh, 'more', GL.m0, more.open * 5, GM_N * 5);
  goalRowsShow_(sh, 'moreAdd', GL.moreAdd, more.open < GM_N ? 1 : 0, 1);
  const on = (s.all || []).some(x => x.i >= 0 && x.share > 0), head = GOAL_HEADS[1] + (on ? ' · ' + Math.round(s.all[0].share * 100) + ' % вільних' : ''), h = sh.getRange(GL.head, 2);
  if (String(h.getValue()) !== head) h.setValue(head);
}

/** Правка в блоках (goalEdit_): нова ціль, суми словами. → true: перерахувати */
function moreEdit_(sh, r0, r1, c0, c1) {
  const dp = PropertiesService.getDocumentProperties(), open = Math.min(GM_N, Number(dp.getProperty(GM_PROP) || 0)), read = () => sh.getRange(GL.m0, 2, GM_N * 5, 1).getValues().map(r => r[0]);
  const last = v => { let n = 0; for (let i = 0; i < GM_N; i++) if (v[i * 5] !== '' || v[i * 5 + 1] !== '') n = i + 1; return n; };
  if (r0 <= GL.moreAdd && r1 >= GL.moreAdd && c0 === 1 && sh.getRange(GL.moreAdd, 1).getValue() === true) {
    const i = Math.max(open, last(read()));
    sh.getRange(GL.moreAdd, 1).setValue(false);
    if (i < GM_N) { dp.setProperty(GM_PROP, String(i + 1)); const c = sh.getRange(GL['m' + i] + 2, 2); if (c.getValue() === '') c.setValue(GM_SHARE); }
    return true;
  }
  if (r1 < GL.m0 || r0 >= GL.moreAdd - 1 || c0 > 2 || c1 < 2) return false;
  let gone = false;
  for (let r = Math.max(r0, GL.m0); r <= Math.min(r1, GL.moreAdd - 2); r++) {
    const c = sh.getRange(r, 2), k = (r - GL.m0) % 5, v = c.getValue(), x = typeof v === 'string' && v !== '' ? goalSum_(v) : null;
    if (k === 1 && x && x.v !== null && (!x.cur || x.cur === '₴')) c.setValue(x.v);                       // з валютою лишається текстом: «3 000 $»
    if (k === 2 && x && x.v !== null) c.setValue(Math.min(100, x.v));
    if (k === 2 && typeof v === 'number' && v > 0 && (v < 1 || /%/.test(String(c.getDisplayValue())))) c.setNumberFormat('#,##0').setValue(Math.min(100, Math.round(v * 100)));   // «20%» таблиця сама робить числом 0,2
    if (k < 2 && v === '') gone = true;
  }
  const n = last(read());
  dp.setProperty(GM_PROP, String(gone ? n : Math.max(open, n)));                                          // стерли й назву, й суму останньої: її блок зникає
  return true;
}

/* ---------- закрився платіж: кому віддати ---------- */

/** Чиста функція: нові частки (цілі %, головна перша), коли звільнені per ₴ на місяць ідуть цілі k. all: goalAllState_, free: скільки лишається на місяць разом зі звільненим. */
function moreShift_(all, free, per, k) {
  const was = Math.max(0, free - per), v = all.map((x, i) => Math.round((x.share * was + (i === k ? free - was : 0)) / free * 100)), rest = v.slice(1).reduce((a, b) => a + b, 0);
  if (rest > 100) v[1 + v.slice(1).indexOf(Math.max(...v.slice(1)))] -= rest - 100;                        // округлення
  v[0] = 100 - Math.min(100, rest);
  return v;
}
/** Чиста функція: відповіді на «кому віддати»: цілі й запас. Одна ціль і запасу немає: питати нема про що ([]). s: стан цілі (goalCount_) */
function freedList_(s) {
  const all = (s.all || []).filter(x => !x.done), res = typeof s.res === 'number';
  return all.length > 1 ? [FREED_SAME].concat(all.map(x => FREED_GOAL + ' «' + x.name + '»'), res ? [FREED_RES] : []) : res ? [FREED_GOAL, FREED_RES] : [];
}
/** Записати відповідь. x: { name, per } → { ok, text, date } */
function freedPut_(ss, x, v) {
  const sh = ss.getSheetByName(GOAL_SHEET), s = jsonProp_(PropertiesService.getDocumentProperties(), GOAL_PROP) || {}, all = s.all || [], k = all.findIndex(y => FREED_GOAL + ' «' + y.name + '»' === v), free = s.months && s.months.length ? s.months[0].free : 0;
  if (v === FREED_RES) {
    const now = (goalFacts_(ss).lines.find(l => l.kind === 'res') || {}).per || resRead_(ss).per, to = round2_(now + x.per);      // щомісячне «Регулярних» на цю банку теж враховано
    sh.getRange(GL.resPer, 2).setValue(to);
    return { ok: true, date: true, text: 'у запас щомісяця ' + money0_(to) };
  }
  if (k < 0) return { ok: true, text: 'записано' };
  if (!(free > x.per)) return { ok: true, text: 'плюсу поки замало: частки ті самі' };
  const n = moreShift_(all, free, x.per, k);
  all.forEach((y, i) => { if (y.i >= 0 && (y.share > 0 || i === k)) sh.getRange(GL['m' + y.i] + 2, 2).setValue(n[i]); });
  return { ok: true, date: true, text: 'частки: ' + all.map((y, i) => (y.done || (!n[i] && i !== k) ? '' : y.name + ' ' + n[i] + ' %')).filter(Boolean).join(', ') };
}

/* ---------- незвичайний місяць ---------- */

/** Чиста функція: про який місяць питати цього тижня: останні вісім днів місяця: про наступний. '' : не час */
function monAsk_(today) { return dayDiff_(lastDayOf_(today.slice(0, 7)), today) < MON_DAYS ? nextYm_(today.slice(0, 7)) : ''; }
/** Чиста функція: запитання. mon: { ym, what (обрано, чекаємо суму), n (скільки вже додано) } */
function monQ_(mon) {
  const name = tgpCap1_(ymName_(mon.ym));
  return mon.what ? { key: 'mon|' + mon.ym, kind: 'mon', num: true, text: name + '\n' + mon.what + ': скільки приблизно?' } :
    { key: 'mon|' + mon.ym, kind: 'mon', list: [mon.n ? MON_DONE : MON_NONE].concat(Object.keys(MON_ASK)), text: name + '\n' + (mon.n ? 'ще щось?' : 'чим не схожий на звичайний?') };
}
/** Відповідь: що саме, далі сума: разовий план посеред місяця. → як fiveAnswer_; next: наступне запитання на тому самому місці */
function monAnswer_(ss, v) {
  const x = fiveGet_(), m = x.mon, a = String(v).trim();
  if (!m) return { ok: true, text: 'записано' };
  if (!m.what) {
    if (!(a in MON_ASK)) { delete x.mon; fivePut_(x); return { ok: true, text: m.n ? 'записано в «' + JOURNAL + '»' : 'гаразд, як завжди' }; }
    m.what = a; fivePut_(x);
    return { ok: true, text: a, next: monQ_(m) };
  }
  const sum = goalSum_(v).v, types = catTypes_(ss), inc = m.what === MON_IN, cat = MON_ASK[m.what] in types ? MON_ASK[m.what] : inc ? '' : 'Інші витрати';
  if (!sum) return { ok: false, text: 'напишіть суму числом' };
  if (!payJournal_(ss, m.ym + '-15', sum, cat, tgpCap1_(ymName_(m.ym)) + ': ' + m.what, inc ? STATUS_WAIT : STATUS_PLAN)) return { ok: false, text: 'у «' + JOURNAL + '» немає вільного рядка' };
  m.what = ''; m.n = (m.n || 0) + 1; fivePut_(x);
  PropertiesService.getDocumentProperties().setProperty('lastEdit', String(Date.now()));
  return { ok: true, date: true, text: money0_(sum), next: monQ_(m) };
}

/* ---------- свята ---------- */

/** Чиста функція: чи час питати про свята: з 1 листопада до 20 грудня, раз на рік. → рік або '' */
function xmasAsk_(today, done) { const y = today.slice(0, 4), md = today.slice(5); return md >= '11-01' && md <= '12-20' && String(done || '') !== y ? y : ''; }
function xmasQ_(y) { return { key: 'xmas|' + y, kind: 'xmas', num: true, text: '🎄 Свята\nскільки на подарунки, стіл і поїздку? 0: не треба' }; }
/** Відповідь: окремий бюджет на грудень (місця на «Регулярних» немає: разовий план 20 грудня). 0: цього року без нього. */
function xmasPut_(ss, y, v) {
  const zero = v === 0 || String(v).trim() === '0', sum = goalSum_(v).v, x = fiveGet_(), today = todayKey_(ss), cat = XMAS_CAT in catTypes_(ss) ? XMAS_CAT : 'Інші витрати';
  if (!zero && !sum) return { ok: false, text: 'напишіть суму числом; 0: не треба' };
  x.xmas = y; delete x.holi; fivePut_(x);
  if (zero) return { ok: true, text: 'цього року без окремого бюджету' };
  if (!payPut_(ss, { name: XMAS_NAME + ' ' + y, cat: cat, amt: sum, day: 1, kind: RK.budget, from: y + '-12-01', to: y + '-12-31' }) && !payJournal_(ss, y + '-12-20', sum, cat, XMAS_NAME + ' ' + y, STATUS_PLAN)) return { ok: false, text: payFull_() };
  const weeks = Math.floor(dayDiff_(y + '-12-20', today) / 7);
  PropertiesService.getDocumentProperties().setProperties({ reg_edit: String(Date.now()), lastEdit: String(Date.now()) });
  return { ok: true, date: true, text: 'окремий бюджет на грудень' + (weeks > 1 ? ': до 20.12 це ' + money0_(Math.ceil(sum / weeks / 10) * 10) + ' на тиждень' : '') };
}
