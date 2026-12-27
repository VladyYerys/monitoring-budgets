/** 56_Reserve.gs: «🛟 Запас»: сюрприз оплачує запас, а не ціль; непланове ввечері, день доходу, правило для неочікуваних грошей (версія 0.10.0). */

/*
 * Блок «🛟 Запас на непередбачене» на «🎯 Мої цілі»: банка, скільки в ній є, скільки додаєте щомісяця, скільки хочете тримати. Доки запас збирається, його
 * частка з вільних грошей на ціль не йде (рядок kind 'res' у рахунку дати); зібрали: іде.
 *   Непланове (resOps_): покупка від RES_MIN без плану «Регулярних», у категорії без бюджету, якої немає серед звичних (витрати щонайменше у двох з трьох
 *         останніх повних місяців), або більша за звичний місяць такої категорії. Повного місяця в журналі ще немає: нічого не кажемо, порівняти нема з чим.
 *   Увечері, лише в такий день: один тихий рядок: скільки, що оплатить запас і скільки переказати з банки. Гроші переказуєте ви: таблиця банк лише читає.
 *   Запасу не вистачило: у п'ятницю в «П'яти хвилинах» одне запитання, звідки взяти. Відповідь іде в «Щоденник цілей».
 *   День доходу, тихо: зарплата чи інше щомісячне надходження: обов'язкове, життя, запас, ціль до наступної зарплати. Неочікувані гроші й заробіток другої
 *         роботи: за вашим правилом поділу. Докорів немає; режим «Тиша»: нічого.
 */

const RES_HEAD = '🛟 Запас на непередбачене', RES_KEYS = ['resJar', 'resHave', 'resPer', 'resGoal', 'resRule'];
const RES_LABELS = { resJar: 'Банка запасу', resHave: 'Є в запасі', resPer: 'Додаю щомісяця', resGoal: 'Хочу тримати', resRule: 'Неочікувані гроші' };
const RES_NOTES = { resJar: 'Окрема банка Mono чи інше накопичення («' + PAY_SHEET + '», «Собі й накопичення») на подарунки, ліки й поломки. «Є в запасі» тоді бере скрипт.', resPer: 'Порожньо, а на «' + PAY_SHEET + '» ви відкладаєте щомісяця в банку з цією назвою: береться звідти.',
  resGoal: 'Скільки вистачить на спокій: для початку місяць життя. Зібрали: гроші йдуть на ціль.', resRule: 'Як ділити премію, повернутий борг чи заробіток другої роботи. Підказка в Telegram того ж дня; гроші переказуєте ви.' };
/** Правило для неочікуваних грошей: частки. */
const RES_RULES = { 'борг 50 %, запас 25 %, собі 25 %': { debt: 0.5, res: 0.25, self: 0.25 }, 'борг 40 %, запас 30 %, ціль 30 %': { debt: 0.4, res: 0.3, goal: 0.3 }, 'ціль 50 %, запас 25 %, собі 25 %': { goal: 0.5, res: 0.25, self: 0.25 },
  'усе на ціль': { goal: 1 }, 'не підказувати': null };
const RES_RULE_DEF = 'борг 50 %, запас 25 %, собі 25 %', RES_MIN = 300, RES_MONTHS = 3, INC_MIN = 1000, INC_PROP = 'inc_told';

/* ---------- рахунок ---------- */

/** Вписане в блоці. sav: savingsRows_. → { jar, have, per, goal, rule, on (блоком користуються) } */
function resRead_(ss) {
  const sh = ss.getSheetByName(GOAL_SHEET), out = { jar: '', have: 0, per: 0, goal: 0, rule: '', on: false };
  if (!sh || !modOn_('goal') || !goalLaid_(sh)) return out;
  const v = sh.getRange(GL.resJar, 2, RES_KEYS.length, 1).getValues().map(r => r[0]), n = x => goalSum_(x).v || 0, rule = String(v[4] || '').trim();
  out.jar = String(v[0] || '').trim();
  out.have = goalHave_({ jar: out.jar, typed: n(v[1]), cur: '₴' }, out.jar ? savingsRows_(ss) : [], null, null) || 0;
  out.per = n(v[2]); out.goal = n(v[3]);
  out.on = !!out.jar || out.have > 0 || out.per > 0;
  out.rule = rule in RES_RULES && (out.on || rule !== RES_RULE_DEF) ? rule : '';                 // блоку ще не чіпали: поділу не радимо
  return out;
}

/** Чиста функція: рядок запасу для рахунку дати: щомісяця, доки не зібрано. saves: рядки «Заощаджень» «Регулярних» (kind save). null: нічого не відкладаєте чи вже зібрано */
function resLine_(res, saves, today) {
  const own = res.jar ? (saves || []).find(l => jarKey_(l.name) === jarKey_(res.jar)) : null, per = res.per || (own ? own.per : 0);
  if (!(per > 0) || (res.goal > 0 && res.have >= res.goal)) return null;
  return { name: 'Запас', kind: 'res', per: per, to: res.goal > 0 ? addMonths_(today.slice(0, 7), Math.ceil((res.goal - res.have) / per)) : '' };
}

/** Чиста функція: звичні категорії { категорія: ₴ на місяць }: витрати щонайменше у двох з трьох останніх повних місяців. null: повного місяця ще немає. */
function resUsual_(rows, today, start) {
  const by = {}, out = {};
  let n = 0;
  for (let ym = prevYm_(today.slice(0, 7)), k = 0; k < RES_MONTHS && ym + '-01' >= start; k++, ym = prevYm_(ym)) {
    const m = {};
    rows.forEach(o => { if (o.i === T_SPEND && String(o.key).slice(0, 7) === ym && o.kind !== K_FOP) m[o.c] = (m[o.c] || 0) + workSum_(o); });
    if (!Object.keys(m).length) break;
    n++;
    Object.keys(m).filter(c => m[c] > 0).forEach(c => { (by[c] = by[c] || []).push(m[c]); });
  }
  if (!n) return null;
  Object.keys(by).filter(c => by[c].length >= Math.min(2, n)).forEach(c => { out[c] = by[c].reduce((a, b) => a + b, 0) / n; });
  return out;
}

/**
 * Чиста функція: непланові покупки від from до to (включно). x: { usual (resUsual_), bud: { категорія з бюджетом: true }, used: { рядок, що закрив план: true } }.
 * → [рядки журналу] від більшої
 */
function resOps_(rows, from, to, x) {
  if (!x.usual) return [];
  return rows.filter(o => {
    if (o.blank || !o.key || o.key < from || o.key > to || o.i !== T_SPEND || o.kind === K_FOP || !o.c || isPlan_(o.e) || isDone_(o.e) || x.used[o.row] || x.bud[o.c]) return false;
    if ([CAT_WORK_OUT, CAT_CASH, 'Комісії й відсотки банку'].indexOf(o.c) >= 0 || /^\[/.test(o.d)) return false;
    const v = workSum_(o);
    return v >= RES_MIN && (!(o.c in x.usual) || v > x.usual[o.c]);
  }).sort((a, b) => workSum_(b) - workSum_(a));
}
/** Дані для resOps_ з таблиці. */
function resCtx_(ss, rows, today) {
  const calc = regCalc_(ss, rows, today), used = {}, bud = {};
  (calc.w.used || []).forEach(u => { used[u.row] = true; });
  calc.rules.filter(r => r.budget && r.on).forEach(r => { bud[r.cat] = true; });
  Object.keys(categoryPlans_(ss)).forEach(c => { bud[c] = true; });
  return { usual: resUsual_(rows, today, startKey_(ss)), bud: bud, used: used };
}
/** «Подарунки 700 ₴, Техніка 1 640 ₴». */
function resNames_(ops, max) {
  const by = {}; ops.forEach(o => { by[o.c] = round2_((by[o.c] || 0) + workSum_(o)); });
  const l = Object.keys(by).sort((a, b) => by[b] - by[a]), n = max || 3;
  return l.slice(0, n).map(c => c + ' ' + money0_(by[c])).join(', ') + (l.length > n ? ' і ще ' + (l.length - n) : '');
}
function resSum_(ops) { return round2_(ops.reduce((a, o) => a + workSum_(o), 0)); }

/** Чиста функція: рядок стану блоку. ops: непланове цього місяця; line: resLine_. */
function resText_(res, ops, line, today, sameJar) {
  if (!res.on) return 'Подарунок, ліки, поломка: їх оплачує запас, а не ціль. Оберіть окрему банку й скільки туди йде щомісяця.';
  if (sameJar) return '⚠️ Це та сама банка, що й ціль: гроші рахуються двічі. Для запасу потрібна окрема.';
  const sum = resSum_(ops), out = [];
  if (res.goal > 0) out.push(res.have >= res.goal ? 'Запас повний ✓' : 'Зібрано ' + Math.floor(res.have / res.goal * 100) + ' %' + (line && line.to ? ', повний у ' + ymIn_(line.to) + (line.to.slice(0, 4) === today.slice(0, 4) ? '' : ' ' + line.to.slice(0, 4)) : '') + '.');
  if (sum > 0) out.push('Поза планом цього місяця: ' + resNames_(ops) + '.' + (res.have >= sum ? ' Запас покриває ✓' : ' У запасі бракує ' + money0_(sum - res.have) + '.'));
  else out.push('Поза планом цього місяця нічого.');
  return out.join(' ');
}

/** Чиста функція: вечірній рядок про непланове. '' : не було. */
function resEve_(ops, res, goal) {
  const sum = resSum_(ops), m = money0_;
  if (!res.on || sum < RES_MIN) return '';
  return '🛟 Поза планом: ' + resNames_(ops) + '. ' + (res.have >= sum ? 'Оплатить запас, у ньому ' + m(res.have) + ': перекажіть ' + m(sum) + ' на картку.' + (goal ? ' Ціль на місці.' : '') :
    (res.have > 0 ? 'У запасі ' + m(res.have) + ', бракує ' + m(sum - res.have) : 'Запас ще порожній') + ': звідки взяти, оберете в п\'ятницю.');
}

/** Чиста функція: запитання п'ятниці, коли непланове тижня більше за запас: { need, sum, list: [три відповіді] } або null. hole: найбільша «чорна діра»; goalDays: на скільки далі ціль, якщо взяти з неї. */
function resShort_(ops, res, hole, goalDays) {
  const sum = resSum_(ops), need = round2_(sum - res.have);
  if (!res.on || need < RES_MIN) return null;
  return { need: need, sum: sum, list: [goalDays > 0 ? 'менше на ціль: далі на ' + goalSpan_(goalDays) : 'менше на ціль цього місяця', 'з найближчого доходу', hole ? 'місяць без «' + hole + '»' : 'поповню запас наступного місяця'] };
}

/** Чиста функція: поділити sum за правилом. debt: { name } найдорожчий борг або null (його частка тоді на ціль). → [[₴, куди]] */
function resSplit_(sum, rule, debt, goalName) {
  const r = RES_RULES[rule], out = [], goal = 'на ціль' + (goalName ? ' «' + goalName + '»' : ''), by = {};
  if (!r || !(sum > 0)) return [];
  const put = (k, v) => { if (!by[k]) out.push(by[k] = [0, k]); by[k][0] += v; };
  if (r.debt) put(debt ? 'на борг «' + debt.name + '»' : goal, r.debt * sum);
  if (r.res) put('у запас', r.res * sum);
  if (r.goal) put(goal, r.goal * sum);
  if (r.self) put('собі', r.self * sum);
  out.sort((a, b) => (a[1] === 'собі') - (b[1] === 'собі') || b[0] - a[0]);            // від більшого, собі наприкінці
  let left = Math.round(sum);
  return out.map((x, i) => { const v = i === out.length - 1 ? left : Math.min(left, Math.round(x[0] / 10) * 10); left -= v; return [v, x[1]]; }).filter(x => x[0] > 0);
}
function resSplitText_(sum, rule, debt, goalName) { const l = resSplit_(sum, rule, debt, goalName); return l.length ? 'За вашим правилом: ' + l.map(x => money0_(x[0]) + ' ' + x[1]).join(', ') + '.' : ''; }
/** Чиста функція: найдорожчий борг (комісія за платіж до залишку), без комісій: найменший залишок. null: боргів з відомим залишком немає */
function resDebt_(lines) { return (lines || []).filter(l => l.kind === 'debt' && l.left > 0.5).sort((a, b) => b.fee / b.left - a.fee / a.left || a.left - b.left)[0] || null; }

/* ---------- день доходу ---------- */

/** Надходження з банку, про які ще не казали: зарплата, щомісячне чи неочікуване. Позики, свої ж гроші, повернення й «за роботу» (у них свій рядок): ні. */
function incOps_(rows, today, told) {
  return rows.filter(o => !o.blank && o.bank && o.bank[0] && Number(o.bank[2]) >= INC_MIN && o.key >= addDays_(today, -1) && o.key <= today && o.i === T_IN && o.kind !== K_FOP && !isPlan_(o.e) && !isDone_(o.e) &&
    told.indexOf(String(o.bank[0])) < 0 && [CAT_WORK_IN, CAT_LOAN_IN].indexOf(o.c) < 0 && (o.c !== CAT_FROM_OWN || /фоп/i.test(String(o.bank[1]))));
}

/** Чиста функція: що з доходу до наступної зарплати. a: { sum, next ('рррр-мм-дд'), must, life, res, free (вільно на кінець періоду за планом), goal (назва цілі), all: goalAllState_ (кілька цілей: порівну за частками) } */
function incText_(a) {
  const m = money0_, left = round2_(a.free - a.res), parts = [a.must > 0.5 ? 'обов\'язкове ' + m(a.must) : '', a.life > 0.5 ? 'життя ' + m(a.life) : '', a.res > 0.5 ? 'запас ' + m(a.res) : ''].filter(Boolean);
  return '💰 Прийшло ' + m(a.sum) + '. До ' + dd_(a.next) + ': ' + (parts.length ? parts.join(', ') + '. ' : '') + (left >= 100 ? (a.goal ? incGoals_(Math.floor(left / 10) * 10, a.goal, a.all) : 'Вільні ' + m(Math.floor(left / 10) * 10) + '.') : left > -100 ? 'Рівно впритул.' :
    'Бракує ' + m(-left) + ': «П\'ять хвилин» підкажуть, що перенести.');
}

/** Чиста функція: «На ціль «Дім» можна 1 200 ₴.» або на кілька цілей за частками. */
function incGoals_(sum, goal, all) {
  const l = (all || []).filter(x => !x.done && x.share > 0.004);
  if (l.length < 2) return 'На ціль «' + goal + '» можна ' + money0_(sum) + '.';
  let left = sum;
  return 'На цілі можна ' + money0_(sum) + ': ' + l.slice().sort((a, b) => b.share - a.share).map((x, i, z) => { const v = i === z.length - 1 ? left : Math.min(left, Math.round(sum * x.share / 10) * 10); left -= v; return x.name + ' ' + money0_(v); }).join(', ') + '.';
}

/** Сказати про новий дохід (кінець goalSync_): тихо, раз на операцію. Перший запуск лише запам'ятовує. */
function incNews_(ss, f, s) {
  const dp = PropertiesService.getDocumentProperties(), mem = jsonProp_(dp, INC_PROP), rows = f.src.rows, today = f.today, ops = incOps_(rows, today, mem || []);
  if (!ops.length) { if (!mem) dp.setProperty(INC_PROP, '[]'); return; }
  dp.setProperty(INC_PROP, JSON.stringify((mem || []).concat(ops.map(o => String(o.bank[0]))).slice(-40)));
  if (!mem || !tgReady_() || ntSet_(ss).mode === NT_MODE.quiet) return;
  const sure = sureIn_(f.src.rules, f.src.types), reg = ops.filter(o => sure[o.c] || o.c === CAT_FROM_OWN), odd = ops.filter(o => reg.indexOf(o) < 0), out = [], res = resRead_(ss), sum = l => round2_(l.reduce((a, o) => a + Number(o.bank[2]), 0));
  if (reg.length) {
    const next = fivePayday_(rows, today) || addDays_(lastDayOf_(today.slice(0, 7)), 1), D = mainByLabel_(ss), free = Number(D('Фокус-період: на кінець за планом')), win = rows.filter(o => Number(o.m) === 1 && isPlan_(o.e) && o.key < next && TYPES_IN.indexOf(o.i) < 0 && Number(o.b) > 0);
    const line = f.lines.find(l => l.kind === 'res'), days = Math.min(31, dayDiff_(next, today));
    if (isFinite(free)) out.push(incText_({ sum: sum(reg), next: next, must: sum0_(win.filter(o => !isBudPlan_(o))), life: sum0_(win.filter(isBudPlan_)), res: line ? Math.round(line.per * days / 30 / 10) * 10 : 0, free: free, goal: s && s.sum ? s.name : '', all: s && s.all }));
  }
  if (odd.length) { const t = resSplitText_(sum(odd), res.rule, resDebt_(f.lines), s && s.sum ? s.name : ''); if (t) out.push('💰 Неочікувані ' + money0_(sum(odd)) + '. ' + t); }
  if (out.length) try { tgSend_(out.map(esc_).join('\n')); } catch (e) { /* видно в таблиці */ }
}
function sum0_(l) { return round2_(l.reduce((a, o) => a + (Number(o.b) || 0), 0)); }

/* ---------- аркуш ---------- */

/** Будова блоку (buildGoal_). */
function buildReserve_(ss, sh) {
  const V = () => SpreadsheetApp.newDataValidation(), reg = ss.getSheetByName(REG_SHEET);
  sh.getRange(GL.resHead, 1, 1, 2).setValues([[RES_HEAD, '']]).setFontWeight('bold').setBackground(HDR_HEAD_BG).setFontColor(HDR_HEAD_FG);
  RES_KEYS.forEach(k => { const c = sh.getRange(GL[k], 1).setValue(RES_LABELS[k]).setFontWeight('bold'); if (RES_NOTES[k]) c.setNote(RES_NOTES[k]); });
  sh.getRange(GL.resJar, 2, RES_KEYS.length, 1).setBackground('#fff2cc').setHorizontalAlignment('left').setWrap(true);
  sh.getRange(GL.resHave, 2, 3, 1).setNumberFormat('#,##0');
  if (reg && savingsOk_(reg)) sh.getRange(GL.resJar, 2).setDataValidation(V().requireValueInRange(reg.getRange(RS.name + SAV_FIRST + ':' + RS.name + SAV_LAST)).setAllowInvalid(true).build());
  sh.getRange(GL.resRule, 2).setDataValidation(V().requireValueInList(Object.keys(RES_RULES)).setAllowInvalid(false).build());
  if (sh.getRange(GL.resRule, 2).getValue() === '') sh.getRange(GL.resRule, 2).setValue(RES_RULE_DEF);
  sh.getRange(GL.resSay, 1, 1, 2).merge().setWrap(true).setFontColor('#5f6368').setVerticalAlignment('middle');
}
/** Вписане в блоці за підписами (goalKeep_): { resJar: значення B, … }. */
function resKeep_(v) { const out = {}; RES_KEYS.forEach(k => { const r = v.find(x => String(x[0]) === RES_LABELS[k]); if (r && r[1] !== '') out[k] = k === 'resRule' ? String(r[1]).replace('мету', 'ціль').replace('мета', 'ціль') : r[1]; }); return out; }   // правило словами версій до 1.2.0
function resPut_(sh, keep) {
  RES_KEYS.filter(k => keep[k] !== undefined).forEach(k => { const c = sh.getRange(GL[k], 2), dv = c.getDataValidation(); if (dv) c.clearDataValidations(); try { c.setValue(keep[k]); } finally { if (dv) c.setDataValidation(dv); } });
}

/** Стан блоку (кінець goalSync_): непланове цього місяця, скільки зібрано. */
function resDraw_(ss, sh, f, s) {
  const res = f.res || resRead_(ss), rows = f.src.rows, today = f.today, ops = res.on ? resOps_(rows, today.slice(0, 7) + '-01', today, resCtx_(ss, rows, today)) : [];
  const t = resText_(res, ops, f.lines.find(l => l.kind === 'res') || null, today, !!res.jar && [s.jar].concat((f.more || []).map(x => x.jar)).some(n => n && jarKey_(n) === jarKey_(res.jar))), c = sh.getRange(GL.resSay, 1), h = sh.getRange(GL.resHave, 2);
  if (String(c.getValue()) !== t) { c.setValue(t); sh.setRowHeight(GL.resSay, 10 + 18 * Math.max(1, Math.ceil(t.length / 54))); }
  if (res.jar && h.getValue() !== res.have) h.setValue(res.have);
}

/** Правка в блоці (goalEdit_): суми словами на число. → true: перерахувати */
function resEdit_(sh, r0, r1, c0, c1) {
  if (r1 < GL.resJar || r0 > GL.resRule || c0 > 2 || c1 < 2) return false;
  ['resHave', 'resPer', 'resGoal'].filter(k => GL[k] >= r0 && GL[k] <= r1).forEach(k => { const c = sh.getRange(GL[k], 2), v = c.getValue(), x = typeof v === 'string' && v !== '' ? goalSum_(v).v : null; if (x !== null) c.setValue(x); });
  return true;
}

/* ---------- вечір ---------- */

const EVE_HOURS = [20, 23], EVE_PROP = 'eve';
/** З mbsTick: увечері, лише коли сьогодні (чи вчора пізно) було про що сказати: витрати на роботу, непланове. Один тихий рядок-два на день. */
function eveningIfDue_(ss) {
  const h = hourNow_(ss);
  if (h < EVE_HOURS[0] || h >= EVE_HOURS[1]) return null;                // решту дня: без жодного читання таблиці
  const dp = PropertiesService.getDocumentProperties(), today = todayKey_(ss), e = jsonProp_(dp, EVE_PROP) || {}, work = modOn_('work');
  if (e.d === today) return null;
  const res = resRead_(ss);
  if (!work && !res.on) return null;
  const rows = readJournal_(ss), said = e.ids || [], id = o => String((o.bank || [])[0] || o.ord || o.row), fresh = o => said.indexOf(id(o)) < 0, from = addDays_(today, -1), s = jsonProp_(dp, GOAL_PROP), goal = !!(modOn_('goal') && s && s.date);
  const job = work ? rows.filter(o => o.c === CAT_WORK_OUT && o.key >= from && o.key <= today && workSum_(o)).filter(fresh) : [], odd = res.on ? resOps_(rows, from, today, resCtx_(ss, rows, today)).filter(fresh) : [];
  dp.setProperty(EVE_PROP, JSON.stringify({ d: today, ids: said.concat(job.map(id), odd.map(id)).slice(-60) }));
  if (work) workTidy_(ss, today);
  const text = [workEve_(ss, rows, job, today, goal), resEve_(odd, res, goal)].filter(Boolean);
  if (!text.length || !tgReady_() || ntSet_(ss).mode === NT_MODE.quiet) return null;
  try { tgSend_(text.map(esc_).join('\n')); } catch (err) { /* завтра */ }
  return true;
}
