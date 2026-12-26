/** 51_Quiet.gs: режими сповіщень «Тиша · Картинка · Усе»: ранкова картинка, година і рядок зі звуком, коли горить (версія 0.6.0). */

/*
 * Режим, годину й «Рядок, коли горить» людина обирає вгорі аркуша «🔔 Сповіщення» або в «🚀 Підключенні», крок 2 (47_Notify.gs, ntSet_).
 *   Картинка (типово)  о вибраній годині один графік «Гроші до зарплати» з трьома цифрами в підписі; тиждень, місяць і кінець імпорту за період теж
 *                      лише графіками. Без тексту й без звуку. Графік не вийшов: той самий підпис коротким рядком.
 *   Тиша               не приходить нічого.
 *   Усе                тексти й графіки за таблицею «🔔 Сповіщень» (31_Telegram.gs, 32_Reports.gs), теж без звуку.
 * Рядок, коли горить (у будь-якому режимі, єдине зі звуком): раз на день перед ранковим перевіряємо три речі, про які мовчати дорого:
 *   гроші   за 7 днів за планом забракне навіть з лімітом: раз, коли до цього 2…7 днів, і ще раз напередодні;
 *   строк   завтра (чи сьогодні): податок ФОП, внесок для грейсу; дохід ФОП дійшов до 90 чи 100 % ліміту групи;
 *   банк    учора за весь день жодного вдалого імпорту (усі банки чи один з них) або журнал заповнений і нові операції не вміщаються: раз, далі раз на 3 дні.
 * Що вже сказано, пам'ятає властивість voice: те саме щодня не повторюється.
 */

const VOICE_DAYS = 7, VOICE_NEAR = 1, VOICE_BANK_EVERY = 3, VOICE_GRACE_DAYS = 2;

/* ---------- година ---------- */

/** Розклад ранкового на годину з «🔔 Сповіщень»: ставить знову, лише якщо година змінилась чи розкладу немає. → true, якщо переставлено */
function morningSlotFix_(ss) {
  const hour = ntSet_(ss).hour;
  if (hasTrigger_(TRG.morning) && Number(PropertiesService.getDocumentProperties().getProperty('tg_hour') || 0) === hour) return false;
  ensureMorningTrigger_();
  return true;
}

/** Словами для підказок: «щодня о 7:00 один графік, без звуку». */
function ntModeText_(ss) {
  const s = ntSet_(ss), at = 'щодня ' + ntHour_(s.hour);
  return s.mode === NT_MODE.quiet ? 'режим «Тиша»: нічого не надсилаю' + (s.voice ? ', крім рядка, коли горить' : '') :
    s.mode === NT_MODE.all ? 'режим «Усе»: підсумок ' + at + ', тексти без звуку' : at + ' один графік «Гроші до зарплати», без звуку й тексту';
}

/* ---------- ранкове в режимах «Картинка» і «Тиша» ---------- */

/**
 * Ранкове без тексту: рядок, коли горить (зі звуком), і графік (режим «Картинка»). test: з меню «🌅 Як уранці»: день не позначає, пам'ять «горить» не міняє.
 * Помилка Telegram: { ok: false }, розклад спробує ще раз за 20 хв (рядок «горить», що вже пішов, не повториться).
 */
function sendQuiet_(ss, test) {
  const dp = PropertiesService.getDocumentProperties(), set = ntSet_(ss), today = todayKey_(ss), rows = readJournal_(ss).filter(o => !o.blank && o.key), D = mainByLabel_(ss);
  const out = { ok: true, mode: set.mode, voice: '', pics: 0, picsErr: '', skipped: '' };
  perfLap_('build');
  out.voice = voiceSend_(ss, { rows: rows, D: D, today: today, test: test });
  perfLap_('tg');
  if (set.mode === NT_MODE.pic) {
    const p = picsOnly_(ss, 'morning', { rows: rows, keys: ['pay', 'fc', 'b60'], max: 1, tail: quietTail_(ss, D, today, test) });
    out.pics = p.n; out.picsErr = p.err; out.text = p.text || '';
    if (!p.n && !p.text) out.skipped = p.err || TGP_NO_DATA;
    ntMark_(ss, 'morning', out.skipped ? '⏭ ' + out.skipped : (p.n ? '✅ графік' : '✅ рядок (графік не вийшов)') + (test ? ' (вручну)' : ''));
  } else { out.skipped = 'режим «' + set.mode + '»'; ntMark_(ss, 'morning', '⏭ ' + out.skipped); }
  if (!test) dp.setProperties({ tg_sent_day: today, tg_prev_day: today });
  return out;
}

/** Графіки сповіщення id без тексту (режим «Картинка»). Не вийшли: їхні підписи коротким тихим рядком. Telegram недоступний: помилка. → tgPics_ і text */
function picsOnly_(ss, id, opt) {
  const p = tgPics_(ss, id, Object.assign({ force: true }, opt));
  if (!p.n && p.caps.length) { p.text = p.caps.join('\n'); tgSend_(esc_(p.text)); }
  return p;
}

/** Під підписом картинки: лише коли цифрам не можна вірити цілком. '' : усе гаразд. test: про помилку версії скажемо й за розкладом. */
function quietTail_(ss, D, today, test) {
  const dp = PropertiesService.getDocumentProperties(), tz = ss.getSpreadsheetTimeZone(), out = [], last = dp.getProperty('bank_last_ok') || '', fail = jsonProp_(dp, 'schema_fail');
  const seen = D('Сьогодні'), up = PropertiesService.getUserProperties();
  if (seen !== null && dateKey_(seen, tz) !== today) out.push('⚠️ Таблиця ще рахує за вчора.');
  if (up.getProperty('mono_token') && hasTrigger_(TRG.imp) && last && new Date(last).getTime() < Utilities.parseDate(addDays_(today, -1) + ' 21:00:00', tz, 'yyyy-MM-dd HH:mm:ss').getTime())
    out.push('⚠️ Банк востаннє ' + Utilities.formatDate(new Date(last), tz, 'dd.MM HH:mm') + ': цифри неповні.');
  if (fail && fail.to === schemaLast_()) out.push('⚠️ Оновлення таблиці зупинилось: меню «🩺 Стан таблиці».');
  const info = jsonProp_(dp, 'ver_info'), bad = verCritical_(info);
  if (bad && dp.getProperty('ver_told') !== info.version) {
    out.push('⚠️ Оновіть шаблон: у вашій версії виправили ' + bad.text + '. Як: меню «🩺 Стан таблиці».');
    if (!test) dp.setProperty('ver_told', info.version);
  }
  return out.join('\n');
}

/**
 * Чиста функція: підпис ранкової картинки, три цифри: «мої» зараз, на день, скільки лишиться до зарплати.
 * f: { own, day, tot, end ('рррр-мм-дд': останній день періоду), pay (є дата зарплати), credit, next (період закінчується сьогодні), from (наступна зарплата), today }
 */
function payCap_(f) {
  const M = v => money0_(v).replace(/ /g, '\u00a0');                      // сума не рветься на два рядки
  const own = 'Мої ' + M(f.own) + (f.own < -0.5 && f.credit ? ' (з ліміту)' : ''), till = f.pay ? 'до зарплати ' + dd_(addDays_(f.end, 1)) : 'до кінця місяця';
  const left = f.tot < -0.5 ? 'забракне ' + M(-f.tot) + (f.credit ? ', піде з ліміту' : '') : 'лишиться ' + M(f.tot), day = f.day >= 0.5 ? 'на день ' + M(f.day) : '';
  if (f.next) return [own, 'зарплата ' + (f.from > f.today ? (f.from === addDays_(f.today, 1) ? 'завтра' : dd_(f.from)) : dd_(f.from) + ' ще не прийшла'),
    'після неї до ' + dd_(f.end) + ' ' + left + (day ? ', ' + day : '')].join(' · ');
  return [own, day, till + ' ' + left].filter(Boolean).join(' · ');
}

/* ---------- рядок, коли горить ---------- */

/** Перевірити й надіслати (зі звуком) те, про що ще не казали. m: { rows, D, today, test }. test: нічого не запам'ятовує. → надісланий текст або '' */
function voiceSend_(ss, m) {
  if (!ntSet_(ss).voice) return '';
  const dp = PropertiesService.getDocumentProperties();
  let v;
  try { v = voicePick_(voiceFacts_(ss, m), m.test ? {} : jsonProp_(dp, 'voice') || {}, m.today); } catch (e) { return ''; }        // без цифр не лякаємо
  if (v.lines.length) tgSend_(v.lines.join('\n'), true);
  if (!m.test) {
    const s = JSON.stringify(v.mem);
    if (s !== (dp.getProperty('voice') || '{}')) dp.setProperty('voice', s);
    v.fop.forEach(x => dp.setProperty(x.prop, String(x.lvl)));             // той самий поріг ліміту доходу вдруге не скаже ні цей рядок, ні текст режиму «Усе»
  }
  return v.lines.join('\n');
}

/** Факти для «горить» з таблиці. → { gap, avail, limit, pays, tips, tax, grace, fop, bank (з якого дня), part: [{ name, from }], lost } */
function voiceFacts_(ss, m) {
  const D = m.D, tz = ss.getSpreadsheetTimeZone(), today = m.today, tomorrow = addDays_(today, 1), credit = modOn_('credit'), dp = PropertiesService.getDocumentProperties();
  const f = { limit: credit && Number(D('Кредитний ліміт') || 0) > 0, avail: D(credit ? 'Доступно з лімітом' : 'На картці зараз'), gap: planGap_(D, tz), pays: [], tips: [], tax: [], grace: null, fop: [], bank: '', part: [], lost: 0 };
  const eff = o => (o.key < today ? today : o.key), plans = m.rows.filter(o => Number(o.m) === 1 && isPlan_(o.e));
  if (f.gap) {
    f.pays = plans.filter(o => !isBudPlan_(o) && Number(o.ai) < 0 && eff(o) === f.gap.from).sort((a, b) => Number(b.b) - Number(a.b)).map(o => ({ name: planName_(o), sum: Number(o.b) || 0 }));
    let flex = null;
    try { flex = planFlexFn_(regList_(ss), regDict_(ss).dict); } catch (e) { flex = null; }
    f.tips = gapMoves_(m.rows, today, f.gap.to, f.gap.need, flex).moves.map(o => ({ name: planName_(o), sum: Number(o.b) || 0 }));
  }
  if (modOn_('fop')) {
    f.tax = plans.filter(o => o.d.indexOf(FOP_TAG) === 0 && (o.key === today || o.key === tomorrow)).map(o => ({ name: o.d.slice(FOP_TAG.length).split(' · ')[0], sum: Number(o.b) || 0, key: o.key }));
    const fops = fopList_(ss), rates = fops.length ? fopRates_(ss, Number(today.slice(0, 4))) : null, y = today.slice(0, 4);
    if (rates) fops.forEach(x => {
      const inc = fopIncome_(m.rows, x.name, fops.length <= 1, y + '-01-01', (Number(y) + 1) + '-01-01'), lim = rates.limit[x.group], pct = lim ? inc / lim : 0, lvl = pct >= 1 ? 100 : pct >= 0.9 ? 90 : 0;
      const k = 'fop_lvl:' + x.name + ':' + y;
      if (lvl > Number(dp.getProperty(k) || 0)) f.fop.push({ prop: k, lvl: lvl, name: x.name, group: x.group, pct: Math.round(pct * 100), inc: inc, lim: lim });
    });
  }
  if (f.limit) {
    const need = Number(D('Грейс: переказами (оцінка)') || 0), dl = D('Грейс: строк'), key = dl === null ? '' : dateKey_(dl, tz);
    if (need > 0.5 && /^\d{4}-/.test(key) && dayDiff_(key, today) >= 0 && dayDiff_(key, today) <= VOICE_GRACE_DAYS) f.grace = { key: key, sum: need };
  }
  const last = dp.getProperty('bank_last_ok') || '';
  if (last && PropertiesService.getUserProperties().getProperty('mono_token') && hasTrigger_(TRG.imp)) {
    const k = Utilities.formatDate(new Date(last), tz, 'yyyy-MM-dd');
    if (k < addDays_(today, -1)) f.bank = k;                            // учора за весь день жодного вдалого імпорту
  }
  const bad = jsonProp_(dp, 'bank_bad');
  if (bad && hasTrigger_(TRG.imp)) {
    f.part = Object.keys(bad.b || {}).filter(n => bad.b[n] < addDays_(today, -1)).map(n => ({ name: n, from: bad.b[n] }));
    f.lost = Number(bad.lost) || 0;
  }
  return f;
}

/** Чиста функція: що сказати з фактів f (voiceFacts_) і що вже сказано (mem). → { lines (HTML), mem (що запам'ятати), fop } */
function voicePick_(f, mem, today) {
  const lines = [], said = {}, next = {}, tomorrow = addDays_(today, 1), day = k => (k <= today ? 'Сьогодні' : k === tomorrow ? 'Завтра' : dd_(k));
  Object.keys(mem.said || {}).forEach(k => { if (mem.said[k] >= today) said[k] = mem.said[k]; });      // минулі строки забуваємо
  const once = (k, till) => { if (said[k]) return false; said[k] = till; return true; };
  // гроші
  const g = f.gap, left = g ? dayDiff_(g.from, today) : 99, was = mem.gap || null;
  if (g && left <= VOICE_DAYS) {
    const near = left <= VOICE_NEAR, same = was && was.day > addDays_(today, -10) && Math.abs(dayDiff_(was.from, g.from)) <= 3;
    if (!same || (near && !was.near)) {
      const p = f.pays[0], tip = f.tips.slice(0, 2).map(x => '«' + esc_(x.name) + '» ' + money0_(x.sum)).join(', ');
      lines.push('🔴 <b>' + (near && p && f.avail !== null && p.sum > Number(f.avail) ? day(g.from) + ' «' + esc_(p.name) + '» ' + money0_(p.sum) + '</b>, а є ' + money0_(Math.max(0, f.avail)) + (f.limit ? ' разом з лімітом' : '') :
        day(g.from) + ' забракне ' + money0_(g.need) + '</b>' + (f.limit ? ' навіть з лімітом' : '')) + '.' + (g.close ? ' Надходження: ' + dd_(g.close) + '.' : '') + (tip ? ' Можна перенести: ' + tip + '.' : ''));
      next.gap = { from: g.from, near: near, day: today };
    } else next.gap = Object.assign({}, was, { near: was.near || near });
  } else if (was && was.day > addDays_(today, -10)) next.gap = was;      // розрив зник: завтра може вернутись той самий
  // строки
  const tax = f.tax.filter(x => once('tax ' + x.name, x.key));
  ['Сьогодні', 'Завтра'].forEach(d => {
    const t = tax.filter(x => day(x.key) === d);
    if (t.length) lines.push('🧾 <b>' + d + ' строк податку</b>: ' + t.map(x => esc_(x.name) + ' ' + money0_(x.sum)).join('; ') + '.');
  });
  if (f.grace && once('grace ' + f.grace.key, f.grace.key)) lines.push('💳 <b>До ' + dd_(f.grace.key) + ' внесіть ' + money0_(f.grace.sum) + '</b> на картку, інакше банк нарахує відсотки за ліміт.');
  f.fop.forEach(x => lines.push((x.lvl >= 100 ? '⛔' : '🧾') + ' <b>ФОП ' + esc_(x.name) + ': ' + x.pct + ' % ліміту доходу</b> ' + x.group + ' групи за рік (' + money0_(x.inc) + ' з ' + money0_(x.lim) + ').'));
  // банк
  const bank = [];
  if (f.bank) bank.push(['усі ' + f.bank, '🏦 <b>Банк не імпортується з ' + dd_(f.bank) + '</b>: цифри в таблиці старі. Причина: меню «🩺 Стан таблиці».']);
  else f.part.forEach(p => bank.push([p.name + ' ' + p.from, '🏦 <b>' + esc_(p.name) + ' не імпортується з ' + dd_(p.from) + '</b>. Причина: меню «🩺 Стан таблиці».']));
  if (f.lost) bank.push(['журнал', '🏦 <b>Журнал заповнений</b>: не вмістилось операцій з банку: ' + f.lost + '. Звільніть місце: «🧰 Ще → ' + WIPE_T + '…».']);
  bank.forEach(x => {
    const was = (mem.bank || {})[x[0]], say = !was || dayDiff_(today, was) >= VOICE_BANK_EVERY;
    if (say) lines.push(x[1]);
    (next.bank = next.bank || {})[x[0]] = say ? today : was;
  });
  if (Object.keys(said).length) next.said = said;
  return { lines: lines, mem: next, fop: f.fop };
}

/* ---------- меню ---------- */

/** «🌅 Як уранці»: рівно те, що надходить за розкладом у вибраному режимі. */
function telegramMorningNow() {
  const T = '🌅 Як уранці';
  if (!menuOk_(T)) return;
  const ss = SpreadsheetApp.getActive(), set = ntSet_(ss);
  if (set.mode === NT_MODE.all) { telegramTestNow(); return; }
  let r;
  try { r = sendQuiet_(ss, true); } catch (e) { show_(T, ['⚠️ Не надіслано: ' + esc_(e && e.message || e)]); return; }
  const where = 'Режим і година: аркуш «' + NOTIFY_SHEET + '», угорі.';
  show_(T, [set.mode === NT_MODE.quiet ? 'Режим «Тиша»: вранці нічого не приходить.' : r.pics ? 'Надіслано ✓: один графік, як щодня ' + ntHour_(set.hour) + '.' :
    r.text ? 'Графік не вийшов (' + esc_(r.picsErr) + '), тож надіслано його підпис.' : '⚠️ Графіка немає: ' + esc_(r.skipped) + '.',
    !set.voice ? 'Рядок, коли горить: вимкнено.' : r.voice ? 'Зараз горить, тож прийшов ще й рядок зі звуком.' : 'Рядок, коли горить: зараз нічого не горить.', where]);
}
