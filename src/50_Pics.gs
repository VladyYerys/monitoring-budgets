/** 50_Pics.gs: графіки картинками в Telegram: вигляд, свій набір на кожне сповіщення, дані з журналу (версії 0.5.22 і 0.5.23). */

/*
 * Після тексту сповіщення йде графік про те саме, про що текст (tgPics_). Картинку малює сервіс графіків Google (Charts) з таблиці даних,
 * яку скрипт збирає сам: з «Даних графіків» (ті самі числа, що на «Charts») або з журналу (тиждень, день, бюджети, план і факт).
 * Нових дозволів це не потребує.
 *
 * Вигляд один на всі (tgpOpts_), під екран телефона: великі підписи, легенда вгорі, вісь значень «80 тис.», підписи осі X рівно й не всі підряд,
 * стовпчики не товщі за TGS.bar. Кольори підібрано парами так, щоб їх розрізняли й люди з порушенням сприйняття кольорів: головне кольором,
 * а те, з чим порівнюємо (минулий тиждень, план, межа), сірим TGS.mute. Червоний лише там, де це «понад межу». Головні цифри йдуть у підпис
 * під картинкою (cap): там вони читаються без збільшення.
 *
 * Набір на сповіщення: tgpKeys_ (перші NT[id].pics графіків, для яких є дані; решта списку: запас). Ранковий: «Залишок: факт і прогноз»
 * і другий графік щодня інший (TGP_ROTA). Вимикач на кожне сповіщення: «🔔 Сповіщення», колонка «Графік». У режимі «Картинка» (типовий,
 * 51_Quiet.gs) вранці йде одна картинка з вашою метою (tgpGoal_; мети немає: «Гроші до зарплати», tgpPay_) і без тексту.
 * Графіки з «Charts» мають запасні способи (TGP_WAYS), якщо сервіс графіків не намалював; графіки з журналу малюються лише ним.
 * Картинка не вийшла: текст уже пішов, причина в «🩺 Стан таблиці» і в самоперевірці наступного ранку.
 */

// Розмір картинки. Ширша за висоту більш як у 1,4 раза: два такі графіки Telegram ставить один під одним на всю ширину, а не поруч удвічі меншими.
const TGP_W = 1000, TGP_H = 600, TGP_ZOOM = 2;                       // ZOOM: шрифти запасних способів (графік таблиці, dashPngBy_)
const TGP_LATE_MS = 4 * 60 * 1000;                                   // запуск уже триває довше: без картинок (межа Google: 6 хв на запуск)
/** Вигляд у пікселях картинки 1000×600 (на телефоні все приблизно в 2,5 раза менше). mute: сірий для порівняння й меж; track: «доріжка» бюджету. */
const TGS = { title: 32, text: 26, line: 5, ref: 4, dash: [16, 11], dots: [4, 9], dot: 18, bar: 60, mute: '#646B77', track: DKC.navy, light: '#8FB8F0', soft: '#C7CBD1', white: '#FFFFFF' };
/**
 * Способи зняти графік з «Charts» картинкою, від основного. data: сервіс Charts малює з таблиці даних, яку скрипт сам читає з «Даних графіків»
 * (порожнє й #N/A стають пропусками лінії, як на аркуші); new: графік таблиці з тих самих діапазонів, не вставлений в аркуш;
 * mod: наш графік з «Charts» збільшеним; sheet: графік з «Charts» як є. Три останні: запас зі старим виглядом.
 * plain і look у назвах: спрощений вигляд способу data і помилка повного вигляду (tgpPng_).
 */
const TGP_WAYS = ['data', 'new', 'mod', 'sheet'];
const TGP_WAY_NAMES = { data: 'намальовано з даних під телефон', plain: 'намальовано з даних, спрощений вигляд', look: 'повний вигляд', new: 'зібрано заново під телефон',
  mod: 'з «Charts», збільшено', sheet: 'з «Charts» як є' };
/** Другий графік ранкового: щодня наступний з цього кола (без тих, яких у таблиці немає). */
const TGP_ROTA = ['days14', 'pace', 'budgets', 'groups', 'ml', 'holes6', 'b60'];
const TGP_NO_DATA = 'для графіка ще немає даних';
const TGP_REST = 'Решта';

/* ---------- дрібне ---------- */

function tgpNum_(v) { return typeof v === 'number' && isFinite(v) ? v : null; }
function tgpIsDate_(x) { return Object.prototype.toString.call(x) === '[object Date]'; }
/** Назва не довша за n знаків (за символами, щоб не розрізати емодзі). */
function tgpCut_(s, n) { const a = Array.from(String(s)); return a.length > n ? a.slice(0, n - 1).join('').trim() + '…' : a.join(''); }
/** «12 340» без знака гривні: для підписів на самій картинці. */
function tgpInt_(v) { return money0_(v).replace(' ₴', ''); }
function tgpCap1_(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
/** «лис 26» з 'yyyy-MM'. */
function tgpYm_(ym) { return MONTHS_UA[Number(ym.slice(5, 7)) - 1].slice(0, 3) + ' ' + ym.slice(2, 4); }
/** Номер дня від початку відліку: за ним ранковий обирає графік з кола. */
function tgpDayNo_(key) { return Math.round(Date.UTC(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8, 10)) / 86400000); }
/** Підпис рядка: «Назва · 1 234» (назва не довша за n знаків). */
function tgpRow_(name, n, fig) { return tgpCut_(name, n) + ' · ' + fig; }
/** Найбільші додатні з { назва: сума } за спаданням: не більше n рядків, решта разом останнім рядком «Решта». → [[назва, сума]] */
function tgpTop_(o, n) {
  const all = Object.keys(o).map(k => [k, round2_(o[k])]).filter(x => x[1] > 0.005).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  if (all.length <= n) return all;
  return all.slice(0, n - 1).concat([[TGP_REST, round2_(all.slice(n - 1).reduce((s, x) => s + x[1], 0))]]);
}
/** Чи малювати межу ліміту: коли залишок до неї ближче, ніж розмах самого графіка (або вже за нею). Далека межа лише стисла б графік. */
function tgpLimitFits_(lo, hi, lim) { return lim !== null && lo - lim <= hi - lo; }

/* ---------- вигляд ---------- */

/** «Круглі» позначки осі значень від lo до hi (4–7 штук). zero: вісь від нуля. */
function tgpTicks_(lo, hi, zero) {
  if (zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
  if (!(hi - lo > 1e-9)) { const pad = Math.abs(lo) * 0.1 || 1; if (!(zero && lo >= 0)) lo -= pad; hi += pad; }
  const raw = (hi - lo) / 4, pow = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10 + 1e-9)), f = raw / pow;
  let step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * pow;
  if (step < 10) step = Math.max(1, Math.ceil(step - 1e-9));          // дрібні шкали: лише цілі позначки
  const a = Math.floor(lo / step + 1e-9) * step, b = Math.ceil(hi / step - 1e-9) * step, out = [];
  for (let i = 0; a + i * step <= b + step * 1e-6; i++) out.push(Math.round((a + i * step) * 100) / 100);
  return out;
}

/** Підпис позначки. Гроші: від 10 тис. у тисячах («−80 тис.», «2,5 тис.»), менші цілком («2 000»). unit: 'pct' («50 %»), 'count' (штуки). top: найбільша позначка за модулем. */
function tgpTickText_(v, top, unit) {
  const a = Math.abs(v), sign = v < 0 ? '−' : '';
  if (unit === 'pct') return sign + Math.round(a) + ' %';
  if (a < 1e-9) return '0';
  if (unit !== 'count' && top >= 10000) { const mln = top >= 1e6, t = a / (mln ? 1e6 : 1000); return sign + String(Math.round(t * (mln ? 100 : 10)) / (mln ? 100 : 10)).replace('.', ',') + (mln ? ' млн' : ' тис.'); }
  return sign + String(Math.round(a)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** Найменше й найбільше значення графіка (для стовпчиків один на одному: суми додатних і від'ємних у рядку). */
function tgpRange_(spec) {
  let lo = Infinity, hi = -Infinity;
  spec.rows.forEach(r => {
    let p = 0, n = 0;
    for (let c = 1; c < r.length; c++) {
      const v = r[c];
      if (typeof v !== 'number' || !isFinite(v)) continue;
      if (spec.stacked) { if (v >= 0) p += v; else n += v; } else { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    }
    if (spec.stacked) { lo = Math.min(lo, n); hi = Math.max(hi, p); }
  });
  return lo === Infinity ? { lo: 0, hi: 1 } : { lo: lo, hi: hi };
}

/**
 * Параметри картинки. spec: { kind: line | column | bar, title, head: ['', назви серій…], rows: [[x, числа або null…]], colors,
 * series (параметри окремих серій), stacked, numX і xTicks (числова вісь X), fit (вісь значень за даними, а не від нуля),
 * unit: 'pct' | 'count' (інакше гроші) }. Одна серія: без легенди (що намальовано, каже назва).
 * plain: спрощений вигляд без власних полів, позначок осі й товщини (запас, якщо з повним сервіс графіків не намалював).
 */
function tgpOpts_(spec, plain) {
  const txt = (color, size, bold) => { const o = { color: color, fontName: 'Arial', fontSize: size }; if (bold) o.bold = true; return o; };
  const bar = spec.kind === 'bar', n = spec.rows.length, legend = spec.head.length > 2, top = legend ? 160 : 100;
  const longest = bar ? Math.max.apply(null, spec.rows.map(r => Array.from(String(r[0])).length)) : 0;
  const left = bar ? Math.min(440, Math.max(180, longest * 15 + 40)) : 150;      // назви рядків зліва: місця стільки, скільки просить найдовша
  const area = { left: left, top: top, width: TGP_W - left - (bar ? 50 : 40), height: TGP_H - top - (bar ? 70 : 80), backgroundColor: DK.tile };
  const o = { title: spec.title, width: TGP_W, height: TGP_H, backgroundColor: DK.tile, fontName: 'Arial', titleTextStyle: txt(DK.text, TGS.title, true), colors: spec.colors,
    legend: legend ? { position: 'top', alignment: 'start', maxLines: 2, textStyle: txt(TGS.soft, TGS.text) } : { position: 'none' },
    lineWidth: TGS.line, pointSize: 0, interpolateNulls: false };
  const val = { textStyle: txt(DK.muted, TGS.text), gridlines: { color: DK.line }, minorGridlines: { count: 0 }, baselineColor: DK.lineHead, format: F_NUM };
  if (!plain) {
    const st = tgpRange_(spec), span = st.hi - st.lo;
    // лінія далеко від нуля: вісь за даними, щоб графік не тулився до краю; близько до нуля: нуль лишається на виду
    const zero = !spec.fit || (st.lo >= 0 && st.lo <= span * 0.6) || (st.hi <= 0 && -st.hi <= span * 0.6);
    let ticks = tgpTicks_(st.lo, st.hi, zero), max = ticks[ticks.length - 1];
    if (spec.unit === 'pct') {                                         // частка свого бюджету: позначки по 50 %, поле не далі за найдовшу смужку
      ticks = [0, 50, 100];
      for (let v = 150; v <= st.hi + 1e-9; v += 50) ticks.push(v);
      max = Math.max(100, Math.ceil(st.hi / 10 - 1e-9) * 10);
    }
    const topV = Math.max(Math.abs(ticks[0]), Math.abs(max)), pad = spec.kind === 'line' ? Math.round((max - ticks[0]) * 3) / 100 : 0;   // лінії: трохи повітря, щоб крайня не лягала на рамку
    val.ticks = ticks.map(v => ({ v: v, f: tgpTickText_(v, topV, spec.unit) }));
    val.viewWindow = { min: ticks[0] - pad, max: max + pad };
    o.chartArea = area;
    const band = (bar ? area.height : area.width) / Math.max(n, 1), side = spec.stacked ? 1 : spec.head.length - 1;
    o.bar = { groupWidth: Math.max(6, Math.round(Math.min(band * 0.72, TGS.bar * side))) };   // тонкі стовпчики: решта смуги лишається повітрям
  }
  const every = n <= 8 ? 1 : n <= 16 ? 2 : n <= 24 ? 3 : n <= 40 ? 5 : n <= 64 ? 7 : 10;
  const cat = spec.numX ? { textStyle: txt(DK.muted, TGS.text), gridlines: { color: DK.tile }, minorGridlines: { count: 0 }, baselineColor: DK.tile }
    : { textStyle: txt(bar ? TGS.soft : DK.muted, TGS.text), slantedText: false, maxAlternation: 1, maxTextLines: 1, showTextEvery: bar ? 1 : every };
  if (spec.numX && spec.xTicks && !plain) cat.ticks = spec.xTicks.map(v => ({ v: v, f: String(v) }));
  o.hAxis = bar ? val : cat; o.vAxis = bar ? cat : val;
  if (spec.series) o.series = spec.series;
  if (spec.stacked) o.isStacked = true;
  return o;
}

/** Графік сервісом Charts з опису spec. Клітинку без числа не ставимо: для таблиці даних це пропуск (null), лінія там рветься. */
function tgpDraw_(spec, plain) {
  const T = Charts.ColumnType, head = spec.head, n = head.length;
  if (!spec.rows || !spec.rows.length) throw new Error('немає даних');
  let dt = Charts.newDataTable().addColumn(spec.numX ? T.NUMBER : T.STRING, String(head[0] || ''));
  for (let c = 1; c < n; c++) dt = dt.addColumn(T.NUMBER, String(head[c] || ''));
  spec.rows.forEach((r, i) => {
    dt = dt.setValue(i, 0, spec.numX ? Number(r[0]) : String(r[0]));
    for (let c = 1; c < n; c++) if (typeof r[c] === 'number' && isFinite(r[c])) dt = dt.setValue(i, c, r[c]);
  });
  const kind = { line: 'newLineChart', column: 'newColumnChart', bar: 'newBarChart' }[spec.kind], o = tgpOpts_(spec, plain);
  let b = Charts[kind]().setDataTable(dt.build()).setDimensions(TGP_W, TGP_H);
  Object.keys(o).forEach(key => { b = b.setOption(key, o[key]); });
  return b.build();
}

/* ---------- дані ---------- */

/**
 * Що потрібно графікам: журнал, «Головне» й описи графіків читаються раз і лише коли знадобились. opt: { rows: уже прочитаний журнал,
 * today, ym: місяць підсумку, fromKey: початок імпорту за період }.
 */
function tgpCtx_(ss, opt) {
  opt = opt || {};
  const tz = ss.getSpreadsheetTimeZone();
  const c = { ss: ss, tz: tz, today: opt.today || todayKey_(ss), ym: opt.ym || '', fromKey: opt.fromKey || '', hour: Number(Utilities.formatDate(new Date(), tz, 'HH')) };
  let rows = opt.rows || null, D = null, specs = null;
  c.rows = () => rows || (rows = readJournal_(ss).filter(o => !o.blank && o.key));
  c.D = label => { if (!D) D = mainByLabel_(ss); return D(label); };
  c.specs = () => specs || (specs = dashSpecs_(chartsGroups_(ss).length, chartsHolesN_(ss), modOn_('credit')));
  return c;
}

/** Чи є графік k у цій таблиці взагалі (даних не читає): графіки з «Charts» за модулем ліміту, групами й «чорними дірами», бюджети за своїм модулем. */
function tgpHas_(ctx, k) {
  const def = TGP_CHARTS[k];
  if (!def) return false;
  if (def.sheet) { const s = ctx.specs()[k]; return !!s && !s.skip; }
  return k === 'goal' ? modOn_('goal') : k !== 'budgets' || modOn_('budgets');
}

/** Дані графіка k з «Даних графіків»: { head, rows } без рядків з порожньою віссю X; null: аркуша чи такого графіка немає. */
function tgpSheet_(ctx, k) {
  const s = ctx.specs()[k], data = ctx.ss.getSheetByName(CH_SHEET);
  if (!s || s.skip || !data) return null;
  const all = dashRows_(data, s.ranges);
  return { head: all[0].map(x => String(x === null || x === undefined ? '' : x)),
    rows: all.slice(1).filter(r => tgpIsDate_(r[0]) || typeof r[0] === 'number' || (typeof r[0] === 'string' && r[0] !== '' && r[0].charAt(0) !== '#')) };
}

/**
 * Витрати з журналу за from…to: за днями й за категоріями. Факти типу «Витрати» (без ФОП), як у тижневому звіті; drafts: ще й чернетки-списання
 * з банку (гроші вже пішли), як «Вчора витрачено» ранкового. → { days: { день: сума }, cats: { категорія: сума }, total }
 */
function tgpSpend_(rows, from, to, drafts) {
  const s = { days: {}, cats: {}, total: 0 };
  rows.forEach(o => {
    if (!o.key || o.key < from || o.key > to) return;
    let v;
    if (o.e === STATUS_DRAFT) {
      if (!drafts || !(Number(o.bank[2]) < 0) || !(o.i === T_SPEND || o.i === '')) return;
      v = -Number(o.bank[2]);
    } else {
      if (Number(o.m) !== 0 || isPlan_(o.e) || o.i !== T_SPEND || o.kind === K_FOP) return;
      v = Number(o.o) || 0;
    }
    addTo_(s.days, o.key, v); addTo_(s.cats, o.c || 'без категорії', v); s.total += v;
  });
  s.total = round2_(s.total);
  return s;
}

/* ---------- графіки з «Даних графіків» (ті самі числа, що на «Charts») ---------- */

function tgpFc_(ctx) {
  const d = tgpSheet_(ctx, 'fc');
  if (!d || !d.rows.length) return { none: TGP_NO_DATA };
  let now = null, low = null, lowAt = '', lo = Infinity, hi = -Infinity, lim = null, dot = false;
  const pts = d.rows.map(r => {
    const key = tgpIsDate_(r[0]) ? dateKey_(r[0], ctx.tz) : '', fact = tgpNum_(r[1]), fore = tgpNum_(r[2]), l = d.head.length > 3 ? tgpNum_(r[3]) : null;
    [fact, fore].forEach(v => { if (v !== null) { lo = Math.min(lo, v); hi = Math.max(hi, v); } });
    if (fact !== null) now = fact;
    if (l !== null) lim = l;
    if (fore !== null && key >= ctx.today && (low === null || fore < low)) { low = fore; lowAt = key; }
    const mark = key && key === ctx.today ? (fact !== null ? fact : fore) : null;
    if (mark !== null) dot = true;
    return [key ? dd_(key) : String(r[0]), fact, fore, l, mark];
  });
  if (lo === Infinity) return { none: TGP_NO_DATA };
  const cr = tgpLimitFits_(lo, hi, lim), series = { 1: { lineDashStyle: TGS.dash } }, base = low !== null ? low : now;
  if (cr) series[2] = { lineDashStyle: TGS.dots, lineWidth: TGS.ref };
  if (dot) series[cr ? 3 : 2] = { pointSize: TGS.dot, lineWidth: 0 };
  return { kind: 'line', fit: true, title: tgpTitle_('fc'), series: series, head: ['', 'Факт', 'Прогноз'].concat(cr ? ['Межа ліміту'] : [], dot ? ['Сьогодні'] : []),
    rows: pts.map(p => [p[0], p[1], p[2]].concat(cr ? [p[3]] : [], dot ? [p[4]] : [])), colors: [DKC.blue, TGS.light].concat(cr ? [TGS.mute] : [], dot ? [TGS.white] : []),
    cap: 'Залишок' + (now !== null ? ': зараз ' + money0_(now) : '') + (low !== null ? ' · найнижче за прогнозом ' + money0_(low) + ' (' + dd_(lowAt) + ')' : '') +
      (lim !== null && !cr && base !== null ? ' · до межі ліміту ' + money0_(base - lim) : '') };   // межа далеко й на графік не потрапила: скажемо словами
}

/**
 * «Гроші до зарплати» (версія 0.6.0): «мої» на кінець кожного дня: від останньої зарплати до сьогодні факт, далі за планами до дня перед наступною
 * зарплатою. Нижче нуля окремим кольором: з ліміту. Кінець і цифри підпису ті самі, що в шапці журналу («фокус»: період закінчується сьогодні, тож
 * показуємо й наступний). Зарплати в планах немає: до кінця місяця.
 */
function tgpPay_(ctx) {
  const P = MAIN_PER, ok = k => /^\d{4}-\d\d-\d\d$/.test(k), key = l => { const v = ctx.D(l), k = v === null ? '' : dateKey_(v, ctx.tz); return ok(k) ? k : ''; };
  const today = ctx.today, cur = key(P.key), nk = Number(ctx.D(P.fNext)) === 1 ? key(P.nKey) : '', till = key(P.fEnd), end = till && till >= today ? till : lastDayOf_(today.slice(0, 7));
  if (!cur) return { none: TGP_NO_DATA };
  const inP = k => ctx.rows().filter(o => o.ajKey === k), a = inP(cur), b = nk ? inP(nk) : [];
  const eff = o => (Number(o.m) === 1 && o.key < today ? today : o.key), v = o => (Number(o.s) || 0) - (Number(o.t) || 0) + (Number(o.ai) || 0);
  const sum = (list, to, plans) => round2_(list.reduce((s, o) => s + (eff(o) <= to && (plans || Number(o.m) !== 1) ? v(o) : 0), 0));
  const facts = a.filter(o => Number(o.m) !== 1 && o.key <= today && v(o)).map(o => o.key).sort();
  if (!facts.length && !a.some(v) && !b.some(v)) return { none: TGP_NO_DATA };
  const min = addDays_(today, -31), from = !facts.length ? today : facts[0] < min ? min : facts[0], now = sum(a, today, false), rows = [], credit = modOn_('credit');
  let prev = null, red = false;
  for (let k = from; k <= end && rows.length < 95; k = addDays_(k, 1)) {
    const fact = k <= today ? sum(a, k, false) : null, plan = k < today ? null : nk && k >= nk ? sum(b, k, true) : sum(a, k, true);
    const minus = plan !== null && (plan < 0 || (prev !== null && prev < 0)), plus = plan !== null && (plan >= 0 || (prev !== null && prev >= 0));   // точка переходу через нуль належить обом лініям
    if (minus) red = true;
    rows.push([dd_(k), fact, plus ? plan : null, minus ? plan : null, k === today ? fact : null]);
    prev = plan;
  }
  const D = (l, x) => { const n = ctx.D(l); return typeof n === 'number' ? n : x; }, last = prev === null ? now : prev, pay = !!till;
  const cap = payCap_({ own: D('Доступно моїх сьогодні', now), day: nk ? D(P.fDay, 0) : D('Можна на день', 0), tot: D(P.fTot, last), end: end, pay: pay, credit: credit, next: !!nk, from: nk, today: today });
  const cols = red ? [0, 1, 2, 3, 4] : [0, 1, 2, 4], series = { 1: { lineDashStyle: TGS.dash } };
  if (red) series[2] = { lineDashStyle: TGS.dash };
  series[red ? 3 : 2] = { pointSize: TGS.dot, lineWidth: 0 };
  return { kind: 'line', title: 'Гроші до ' + (pay ? 'зарплати ' + dd_(addDays_(end, 1)) : 'кінця місяця'), head: cols.map(i => ['', 'Факт', 'За планом', credit ? 'З ліміту' : 'У мінусі', 'Сьогодні'][i]),
    rows: rows.map(r => cols.map(i => r[i])), colors: cols.slice(1).map(i => [null, DKC.blue, TGS.light, credit ? DKC.orange : DKC.red, TGS.white][i]), series: series, cap: cap };
}

function tgpPace_(ctx) {
  const d = tgpSheet_(ctx, 'pace');
  if (!d || !d.rows.length) return { none: TGP_NO_DATA };
  let day = 0, spent = null, even = null, mine = null;
  const rows = d.rows.map(r => {
    const s = tgpNum_(r[1]), e = tgpNum_(r[2]), m = tgpNum_(r[3]);
    if (s !== null) { day = Number(r[0]); spent = s; even = e; }
    if (m !== null) mine = m;
    return [Number(r[0]), s, e];
  });
  if (spent === null) return { none: TGP_NO_DATA };
  return { kind: 'line', numX: true, xTicks: [1, 5, 10, 15, 20, 25, 30], title: tgpTitle_('pace'), head: ['', 'Витрачено', 'Рівний темп'], rows: rows,
    colors: [DKC.orange, TGS.mute], series: { 1: { lineDashStyle: TGS.dash, lineWidth: TGS.ref } },
    cap: 'Мої гроші місяця: на ' + day + '-й день витрачено ' + money0_(spent) + (mine !== null ? ' з ' + money0_(mine) : '') +
      (even !== null ? ' (за рівним темпом було б ' + money0_(even) + ')' : '') };
}

function tgpB60_(ctx) {
  const d = tgpSheet_(ctx, 'b60');
  if (!d || !d.rows.length) return { none: TGP_NO_DATA };
  let now = null, lo = null, loAt = '', hi = null, hiAt = '', lim = null;
  const pts = d.rows.map(r => {
    const key = tgpIsDate_(r[0]) ? dateKey_(r[0], ctx.tz) : '', p = tgpNum_(r[1]), m = tgpNum_(r[2]), bal = p === null && m === null ? null : round2_((p || 0) + (m || 0));
    const l = d.head.length > 3 ? tgpNum_(r[3]) : null;
    if (l !== null) lim = l;
    if (bal !== null) { now = bal; if (lo === null || bal < lo) { lo = bal; loAt = key; } if (hi === null || bal > hi) { hi = bal; hiAt = key; } }
    return [key ? dd_(key) : String(r[0]), bal, l];
  });
  if (now === null) return { none: TGP_NO_DATA };
  const cr = tgpLimitFits_(lo, hi, lim);
  return { kind: 'line', fit: true, title: tgpTitle_('b60'), head: ['', 'Залишок на кінець дня'].concat(cr ? ['Межа ліміту'] : []), rows: pts.map(p => (cr ? p : p.slice(0, 2))),
    colors: [DKC.blue].concat(cr ? [TGS.mute] : []), series: cr ? { 1: { lineDashStyle: TGS.dots, lineWidth: TGS.ref } } : null,
    cap: 'Залишок за 60 днів: зараз ' + money0_(now) + ' · найменший ' + money0_(lo) + (loAt ? ' (' + dd_(loAt) + ')' : '') + ' · найбільший ' + money0_(hi) + (hiAt ? ' (' + dd_(hiAt) + ')' : '') };
}

function tgpGroups_(ctx) {
  const d = tgpSheet_(ctx, 'groups');
  if (!d) return { none: TGP_NO_DATA };
  const all = d.rows.map(r => [String(r[0]), tgpNum_(r[1]) || 0, tgpNum_(r[2]) || 0]), sum = all.reduce((s, x) => s + x[1], 0);
  const list = all.filter(x => x[1] > 0.005 || x[2] > 0.005).sort((a, b) => b[1] - a[1] || b[2] - a[2]).slice(0, 8);
  if (!list.length || !(sum > 0.005)) return { none: 'цього місяця витрат за групами ще немає' };
  return { kind: 'bar', title: tgpTitle_('groups'), head: ['', 'Цей місяць', 'Середній місяць'], rows: list.map(x => [tgpRow_(x[0], 16, tgpInt_(x[1])), x[1], x[2]]),
    colors: [DKC.orange, TGS.mute],
    cap: 'Цей місяць за групами (сіре: середній місяць попереднього кварталу): найбільше ' + list[0][0] + ' ' + money0_(list[0][1]) + ' · разом ' + money0_(sum) };
}

/** Три найбільші «чорні діри» за 6 місяців окремо (у порядку довідника, щоб колір тримався за назвою), решта разом. */
function tgpHoles6_(ctx) {
  const d = tgpSheet_(ctx, 'holes6');
  if (!d || !d.rows.length) return { none: TGP_NO_DATA };
  const cols = d.head.slice(1).map((name, i) => ({ i: i + 1, name: name, sum: d.rows.reduce((s, r) => s + (tgpNum_(r[i + 1]) || 0), 0) }))
    .filter(x => x.name && x.sum > 0.005).sort((a, b) => b.sum - a.sum || a.i - b.i);
  if (!cols.length) return { none: 'непомітних витрат за 6 місяців немає' };
  const keep = cols.slice(0, 3).sort((a, b) => a.i - b.i), rest = cols.slice(3);
  const rows = d.rows.map(r => [String(r[0])].concat(keep.map(x => tgpNum_(r[x.i]) || 0), rest.length ? [round2_(rest.reduce((s, x) => s + (tgpNum_(r[x.i]) || 0), 0))] : []));
  const tot = r => round2_(r.slice(1).reduce((s, v) => s + v, 0)), last = rows[rows.length - 1], prev = rows[rows.length - 2];
  return { kind: 'column', stacked: true, title: tgpTitle_('holes6'), head: [''].concat(keep.map(x => tgpCut_(x.name, 12)), rest.length ? [TGP_REST] : []), rows: rows,
    colors: [DKC.blue, DKC.orange, DKC.green].slice(0, keep.length).concat(rest.length ? [TGS.mute] : []),
    cap: 'Непомітні витрати: ' + last[0] + ' ' + money0_(tot(last)) + (prev ? ' · ' + prev[0] + ' ' + money0_(tot(prev)) : '') };
}

function tgpMl_(ctx) {
  const d = tgpSheet_(ctx, 'ml');
  if (!d || !d.rows.length) return { none: TGP_NO_DATA };
  const rows = d.rows.map(r => [String(r[0]), tgpNum_(r[1]) || 0, tgpNum_(r[2]) || 0]), last = rows[rows.length - 1];
  if (!rows.some(r => r[1] > 0.005 || r[2] > 0.005)) return { none: 'витрат за 6 місяців ще немає' };
  return { kind: 'column', stacked: true, title: tgpTitle_('ml'), head: ['', 'З моїх', 'З ліміту'], rows: rows, colors: [DKC.blue, DKC.orange],
    cap: 'Витрати, ' + last[0] + ': з моїх ' + money0_(last[1]) + ' · з ліміту ' + money0_(last[2]) };
}

/* ---------- графіки з журналу ---------- */

/** Останні 14 днів до вчора. Є «Можна на день»: стовпчик до цієї межі синій, понад неї червоний (межа нинішня: скільки можна на день зараз). */
function tgpDays14_(ctx) {
  const to = addDays_(ctx.today, -1), from = addDays_(to, -13), s = tgpSpend_(ctx.rows(), from, to, true);
  if (!(Math.abs(s.total) > 0.005)) return { none: 'за останні 14 днів витрат немає' };
  const per = Number(ctx.D('Можна на день')), lim = per >= 0.5 ? round2_(per) : 0, rows = [];
  for (let k = from; k <= to; k = addDays_(k, 1)) {
    const v = round2_(s.days[k] || 0);
    rows.push(lim ? [dd_(k), Math.min(v, lim), Math.max(0, round2_(v - lim))] : [dd_(k), v]);
  }
  return { kind: 'column', stacked: !!lim, title: tgpTitle_('days14'), head: lim ? ['', 'До ' + tgpInt_(lim) + ' грн на день', 'Понад це'] : ['', 'Витрати за день'], rows: rows,   // на картинці без знака ₴: його може не бути в шрифті сервісу
    colors: lim ? [DKC.blue, DKC.red] : [DKC.blue],
    cap: 'Витрати по днях: вчора ' + money0_(s.days[to] || 0) + ' · у середньому ' + money0_(s.total / 14) + ' на день' + (lim ? ' · можна на день зараз ' + money0_(lim) : '') };
}

/** Сьогодні за категоріями: факти й чернетки з банку. */
function tgpToday_(ctx) {
  const s = tgpSpend_(ctx.rows(), ctx.today, ctx.today, true), top = tgpTop_(s.cats, 7);
  if (!top.length) return { none: 'сьогодні витрат ще немає' };
  return { kind: 'bar', title: tgpTitle_('today'), head: ['', 'Витрачено'], rows: top.map(x => [tgpRow_(x[0], 16, tgpInt_(x[1])), x[1]]), colors: [DKC.orange],
    cap: 'Сьогодні витрачено ' + money0_(top.reduce((a, x) => a + x[1], 0)) + ': найбільше ' + top[0][0] + ' ' + money0_(top[0][1]) };
}

/**
 * Бюджети категорій цього місяця смужками: скільки бюджету вже використано (кожен проти свого, тож у відсотках), найближчі до межі вгорі.
 * Біля назви: скільки гривень лишилось (з мінусом: на скільки перевищено).
 */
function tgpBudgets_(ctx) {
  const b = budgetLines_(ctx.ss, ctx.rows(), null).filter(x => x.budget > 0.005);
  if (!b.length) return { none: 'бюджетів категорій немає' };
  const pct = x => x.spent / x.budget * 100;
  b.sort((x, y) => pct(y) - pct(x) || (x.cat < y.cat ? -1 : 1));
  const over = b.filter(x => x.over), fast = b.filter(x => !x.over && x.fast);
  return { kind: 'bar', stacked: true, unit: 'pct', title: tgpTitle_('budgets'), head: ['', 'Витрачено', 'Лишилось', 'Понад бюджет'], colors: [DKC.blue, TGS.track, DKC.red],
    rows: b.slice(0, 8).map(x => {
      const p = pct(x), used = round2_(Math.min(p, 100));              // «лишилось» від уже округленого: разом рівно 100 %
      return [tgpRow_(x.cat, 14, x.over ? '−' + tgpInt_(x.spent - x.budget) : tgpInt_(x.budget - x.spent)), used, round2_(100 - used),
        round2_(Math.min(100, Math.max(0, p - 100)))];                // понад бюджет малюємо щонайбільше ще на один бюджет: точна сума стоїть біля назви
    }),
    cap: 'Бюджети місяця: ' + (over.length ? 'перевищено ' + over.length + ' з ' + b.length + ' (' + over[0].cat + ' на ' + money0_(over[0].spent - over[0].budget) + ')' : 'усі ' + b.length + ' у межах') +
      (fast.length ? ' · швидше норми: ' + fast.slice(0, 2).map(x => x.cat).join(', ') : '') };
}

/** Тиждень звіту (минулий пн…нд) по днях проти тижня до того: лише факти, як у тексті «📊 Тиждень». */
function tgpWeekDays_(ctx) {
  const w = weekOf_(ctx.today), cur = tgpSpend_(ctx.rows(), w.from, w.to, false), prev = tgpSpend_(ctx.rows(), w.prevFrom, w.prevTo, false);
  if (!(Math.abs(cur.total) > 0.005) && !(Math.abs(prev.total) > 0.005)) return { none: 'за два тижні фактів-витрат немає' };
  const rows = [];
  for (let i = 0; i < 7; i++) rows.push([WEEKDAYS[(i + 1) % 7], round2_(prev.days[addDays_(w.prevFrom, i)] || 0), round2_(cur.days[addDays_(w.from, i)] || 0)]);
  const diff = cur.total - prev.total, pct = prev.total > 0.005 ? Math.round(Math.abs(diff) / prev.total * 100) : 0;
  return { kind: 'column', title: tgpTitle_('weekDays'), head: ['', 'Тиждень до того', 'Тиждень ' + dd_(w.from) + '–' + dd_(w.to)], rows: rows, colors: [TGS.mute, DKC.orange],
    cap: 'Тиждень ' + dd_(w.from) + '–' + dd_(w.to) + ': ' + money0_(cur.total) + (prev.total > 0.005 ? ', на ' + pct + ' % ' + (diff >= 0 ? 'більше' : 'менше') +
      ', ніж тиждень до того (' + money0_(prev.total) + ')' : '') };
}

/** Найбільші категорії тижня звіту й ті самі категорії тижнем раніше. */
function tgpWeekCats_(ctx) {
  const w = weekOf_(ctx.today), cur = tgpSpend_(ctx.rows(), w.from, w.to, false), prev = tgpSpend_(ctx.rows(), w.prevFrom, w.prevTo, false);
  const top = Object.keys(cur.cats).map(k => [k, round2_(cur.cats[k])]).filter(x => x[1] > 0.005).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 7);
  if (!top.length) return { none: 'за тиждень фактів-витрат немає' };
  return { kind: 'bar', title: tgpTitle_('weekCats'), head: ['', 'Цей тиждень', 'Тиждень до того'], colors: [DKC.orange, TGS.mute],
    rows: top.map(x => [tgpRow_(x[0], 16, tgpInt_(x[1])), x[1], Math.max(0, round2_(prev.cats[x[0]] || 0))]),
    cap: 'Найбільше за тиждень: ' + top[0][0] + ' ' + money0_(top[0][1]) + (prev.cats[top[0][0]] > 0.005 ? ' (тиждень до того ' + money0_(prev.cats[top[0][0]]) + ')' : '') };
}

/** Місяць підсумку ym (типово минулий) за категоріями, від найбільшої: з «Історії категорій», а якщо місяць ще не записано, з журналу. */
function tgpMonthCats_(ctx) {
  const ym = ctx.ym || prevYm_(ctx.today.slice(0, 7)), cats = {}, cs = ctx.ss.getSheetByName(H_CAT_SHEET);
  if (cs && cs.getLastRow() >= H_FIRST) cs.getRange(H_FIRST, 1, cs.getLastRow() - H_FIRST + 1, 6).getValues().forEach(r => {
    if (String(r[0]) === ym && String(r[2]) === T_SPEND && Number(r[5]) > 0.005) addTo_(cats, String(r[1]), Number(r[5]));
  });
  if (!Object.keys(cats).length) { const s = factStats_(ctx.rows(), ym + '-01', lastDayOf_(ym)); Object.keys(s.cats).forEach(k => { cats[k] = s.cats[k]; }); }
  const top = tgpTop_(cats, 8), total = top.reduce((a, x) => a + x[1], 0);
  if (!top.length) return { none: 'за ' + ymName_(ym) + ' витрат немає' };
  return { kind: 'bar', title: tgpCap1_(ymName_(ym)) + ' за категоріями', head: ['', 'Витрати'], rows: top.map(x => [tgpRow_(x[0], 16, tgpInt_(x[1])), x[1]]), colors: [DKC.orange],
    cap: tgpCap1_(ymName_(ym)) + ': витрати ' + money0_(total) + ' · найбільше ' + top[0][0] + ' (' + Math.round(top[0][1] / total * 100) + ' %)' };
}

/** Надходження і всі списання за 6 місяців до ym включно: з «Історії місяців» (ті самі числа, що в тексті підсумку). */
function tgpMonths6_(ctx) {
  const ym = ctx.ym || prevYm_(ctx.today.slice(0, 7)), sh = ctx.ss.getSheetByName(HISTORY_SHEET), iIn = H_COLS.indexOf('Всього надходжень'), iOut = H_COLS.indexOf('Усі списання'), iSp = H_COLS.indexOf(T_SPEND);
  const list = !sh || sh.getLastRow() < H_FIRST ? [] : sh.getRange(H_FIRST, 1, sh.getLastRow() - H_FIRST + 1, H_COLS.length).getValues()
    .filter(r => /^\d{4}-\d\d$/.test(String(r[0])) && String(r[0]) <= ym).sort((a, b) => (String(a[0]) < String(b[0]) ? -1 : 1)).slice(-6);
  if (list.length < 2) return { none: 'в «' + HISTORY_SHEET + '» ще менше двох місяців' };
  const last = list[list.length - 1], inc = Number(last[iIn]) || 0, out = Number(last[iOut]) || 0, net = inc - out;
  return { kind: 'column', title: tgpTitle_('months6'), head: ['', 'Надходження', 'Усі списання'], rows: list.map(r => [tgpYm_(String(r[0])), Number(r[iIn]) || 0, Number(r[iOut]) || 0]),
    colors: [DKC.green, DKC.orange],
    cap: tgpCap1_(ymName_(String(last[0]))) + ': надходження ' + money0_(inc) + ' · усі списання ' + money0_(out) + ' (з них витрати ' + money0_(Number(last[iSp]) || 0) + ') · різниця ' +
      (net >= 0 ? '+' : '') + money0_(net) };
}

/** Виконані регулярні плани місяця ym (типово минулий): план проти факту, найбільші розбіжності вгорі (біля назви: на скільки факт відійшов від плану). */
function tgpPlanFact_(ctx) {
  const ym = ctx.ym || prevYm_(ctx.today.slice(0, 7)), items = pfItems_(ctx.rows(), catTypes_(ctx.ss)).filter(x => x.planKey.slice(0, 7) === ym);
  if (!items.length) return { none: 'за ' + ymName_(ym) + ' виконаних планів немає' };
  const a = pfAgg_(items), top = items.slice().sort((x, y) => Math.abs(y.fact - y.plan) - Math.abs(x.fact - x.plan) || (x.name < y.name ? -1 : 1)).slice(0, 7);
  const gap = x => { const d = Math.round(Math.abs(x.fact) - Math.abs(x.plan)); return d ? (d > 0 ? '+' : '−') + tgpInt_(Math.abs(d)) : ''; };
  return { kind: 'bar', title: tgpTitle_('planfact'), head: ['', 'План', 'Факт'], colors: [TGS.mute, DKC.orange],
    rows: top.map(x => [gap(x) ? tgpRow_(x.name, 16, gap(x)) : tgpCut_(x.name, 22), Math.abs(x.plan), Math.abs(x.fact)]),
    cap: 'План і факт, ' + ymName_(ym) + ': планів ' + a.n + ' · план ' + money0_(a.plan) + ' → факт ' + money0_(a.fact) + ' (' + (a.diff > 0 ? '+' : '') + money0_(a.diff) + ')' };
}

/** Скільки операцій з банку в журналі за місяцями: від початку імпорту за період (без нього: за 6 місяців). */
function tgpPeriodOps_(ctx) {
  let from = /^\d{4}-\d\d-\d\d$/.test(ctx.fromKey) ? ctx.fromKey : '';
  if (!from) { let ym = ctx.today.slice(0, 7); for (let i = 0; i < 5; i++) ym = prevYm_(ym); from = ym + '-01'; }
  const by = {};
  ctx.rows().forEach(o => { if (o.key >= from && o.key <= ctx.today && String(o.bank[0] || '') !== '') addTo_(by, o.key.slice(0, 7), 1); });
  const rows = [], end = ctx.today.slice(0, 7);
  let total = 0;
  for (let ym = from.slice(0, 7), i = 0; ym <= end && i < 36; ym = addDays_(lastDayOf_(ym), 1).slice(0, 7), i++) { rows.push([tgpYm_(ym), by[ym] || 0]); total += by[ym] || 0; }
  if (!total) return { none: 'операцій з банку за цей час у журналі немає' };
  return { kind: 'column', unit: 'count', title: tgpTitle_('periodOps'), head: ['', 'Операцій з банку'], rows: rows, colors: [DKC.blue],
    cap: 'Операцій з банку в журналі з ' + dd_(from) + '.' + from.slice(0, 4) + ': ' + total };
}

/**
 * Усі графіки: назва на картинці, sheet: є на «Charts» (тоді є запасні способи), make(ctx) → опис для tgpDraw_ або { none: чому немає }.
 * Порядок: як у вікні «🖼 Графіки (перевірка)».
 */
const TGP_CHARTS = {
  goal: { title: 'Моя мета', make: ctx => tgpGoal_(ctx) },
  pay: { title: 'Гроші до зарплати', make: tgpPay_ },
  fc: { title: 'Залишок: факт і прогноз', sheet: true, make: tgpFc_ },
  days14: { title: 'Витрати по днях: 14 днів', make: tgpDays14_ },
  pace: { title: 'Мої гроші: витрачено проти темпу', sheet: true, make: tgpPace_ },
  budgets: { title: 'Бюджети: скільки лишилось', make: tgpBudgets_ },
  groups: { title: 'Цей місяць за групами витрат', sheet: true, make: tgpGroups_ },
  ml: { title: 'З моїх чи з ліміту: 6 місяців', sheet: true, make: tgpMl_ },
  holes6: { title: '«Чорні діри»: 6 місяців', sheet: true, make: tgpHoles6_ },
  b60: { title: 'Залишок на кінець дня: 60 днів', sheet: true, make: tgpB60_ },
  today: { title: 'Сьогодні за категоріями', make: tgpToday_ },
  weekDays: { title: 'Тиждень по днях', make: tgpWeekDays_ },
  weekCats: { title: 'Найбільші категорії тижня', make: tgpWeekCats_ },
  monthCats: { title: 'Місяць за категоріями', make: tgpMonthCats_ },
  months6: { title: 'Надходження і списання: 6 місяців', make: tgpMonths6_ },
  planfact: { title: 'Регулярні: план і факт', make: tgpPlanFact_ },
  periodOps: { title: 'Операції з банку за місяцями', make: tgpPeriodOps_ },
};

/** Назва графіка на картинці, у підписі й у підказках. */
function tgpTitle_(k) { return TGP_CHARTS[k] ? TGP_CHARTS[k].title : k; }
/** Та сама назва в лапках для текстів (назва, що вже починається з «, лишається як є). */
function tgpName_(k) { const t = tgpTitle_(k); return t.charAt(0) === '«' ? t : '«' + t + '»'; }

/* ---------- який графік до якого сповіщення ---------- */

/**
 * Графіки сповіщення id за порядком: беруться перші NT[id].pics, для яких є дані, решта списку: запас. Ранковий: прогноз і графік дня з кола
 * TGP_ROTA. Імпорт: удень бюджети, увечері сьогоднішні категорії, на ніч темп місяця (щоб за день тричі не приходило те саме).
 * Підсумок давнішого місяця з меню: лише графіки цього місяця.
 */
function tgpKeys_(id, ctx) {
  if (id === 'morning') {
    const rota = TGP_ROTA.filter(k => tgpHas_(ctx, k)), i = rota.length ? tgpDayNo_(ctx.today) % rota.length : 0;
    return (tgpGoalOn_(ctx) ? ['goal'] : []).concat(['fc'], rota.slice(i), rota.slice(0, i));
  }
  if (id === 'import') return ctx.hour < 15 ? ['budgets', 'today', 'pace'] : ctx.hour < 21 ? ['today', 'budgets', 'pace'] : ['pace', 'today', 'budgets'];
  if (id === 'week') return ['weekDays', 'weekCats', 'groups', 'b60'];
  if (id === 'month') return ctx.ym && ctx.ym !== prevYm_(ctx.today.slice(0, 7)) ? ['monthCats', 'months6'] : ['monthCats', 'months6', 'ml', 'b60'];
  if (id === 'planfact') return ['planfact'];
  if (id === 'period') return ['periodOps', 'b60'];
  return [];
}

/** Словами для підказки «🔔 Сповіщень» і звіту кроку таблиці: що приходить до сповіщення id. */
function tgpWhat_(id) {
  return ({
    morning: 'ваша мета (є мета на «' + GOAL_SHEET + '») і ' + tgpName_('fc') + '; без мети: ' + tgpName_('fc') + ' і другий графік, щодня інший по колу: ' + TGP_ROTA.map(tgpName_).join(', '),
    import: 'один графік: до 15:00 ' + tgpName_('budgets') + ', до 21:00 ' + tgpName_('today') + ', пізніше ' + tgpName_('pace'),
    week: tgpName_('weekDays') + ' і ' + tgpName_('weekCats'),
    month: tgpName_('monthCats') + ' і ' + tgpName_('months6'),
    planfact: tgpName_('planfact'),
    period: tgpName_('periodOps'),
  })[id] || '';
}

/* ---------- картинка ---------- */

/**
 * Графік k картинкою: { key, blob, way, title, cap, icon, errs } | { skip: true, why } (графіка в цій таблиці немає чи ще немає даних) | { err, errs }.
 * Помилку не кидає. Для графіків з «Charts» спосіб, що спрацював, запам'ятовується на сьогодні (властивість tgp_way «спосіб|день»): наступна
 * картинка починає з нього, а завтра знову з основного. probe: усі способи заново, з помилками кожного (errs), нічого не запам'ятовуючи.
 */
function tgpPng_(ctx, k, probe) {
  const msg = e => String(e && e.message || e).slice(0, 160);
  try {
    const def = TGP_CHARTS[k];
    if (!def) return { skip: true, why: 'такого графіка немає' };
    if (!tgpHas_(ctx, k)) return { skip: true, why: def.sheet ? 'у вашій таблиці цього графіка немає (модуль ліміту, групи витрат чи «чорні діри»)' : k === 'goal' ? 'модуль «Моя мета» вимкнено' : 'модуль бюджетів вимкнено' };
    if (def.sheet && !ctx.ss.getSheetByName(CH_SHEET)) return { err: 'немає аркуша «' + CH_SHEET + '»' };
    let ways = ['data'], first = '';
    const dp = PropertiesService.getDocumentProperties();
    if (def.sheet) {
      const saved = String(dp.getProperty('tgp_way') || '').split('|');
      first = !probe && saved[1] === ctx.today && TGP_WAYS.indexOf(saved[0]) >= 0 ? saved[0] : '';
      ways = first ? [first].concat(TGP_WAYS.filter(w => w !== first)) : TGP_WAYS.slice();
    }
    const errs = {};
    let cap = '';
    for (const way of ways) {
      try {
        const out = { key: k, way: way, title: tgpTitle_(k), cap: '', icon: '📈', errs: errs };
        if (way === 'data') {
          const spec = def.make(ctx);
          if (!spec || spec.none) return { skip: true, why: spec && spec.none || TGP_NO_DATA };
          out.title = spec.title; out.cap = spec.cap || ''; out.icon = spec.icon || (spec.kind === 'line' ? '📈' : '📊'); cap = out.icon + ' ' + (out.cap || out.title);
          try { out.blob = tgpDraw_(spec).getAs('image/png'); }
          catch (e) { errs.look = msg(e); out.blob = tgpDraw_(spec, true).getAs('image/png'); out.way = 'plain'; }   // повний вигляд не вийшов: спрощений
        } else out.blob = dashPngBy_(ctx.ss, k, ctx.specs()[k], way);
        if (!out.blob || out.blob.getBytes().length < 200) throw new Error('порожня картинка');
        try { out.blob.setName(k + '.png'); } catch (e) { /* назва файла не критична */ }
        if (def.sheet && !probe && way !== first) dp.setProperty('tgp_way', way + '|' + ctx.today);
        return out;
      } catch (e) { errs[way] = msg(e); }
    }
    return { err: errs[ways[0]] || 'не вдалося', errs: errs, cap: cap };
  } catch (e) { return { err: msg(e) }; }
}

/**
 * Після тексту сповіщення id: його графіки картинками (tgpKeys_). Вимикач: «🔔 Сповіщення», колонка «Графік». Помилку не кидає й сповіщення
 * не зупиняє: текст уже пішов. opt: { mark: текст «Останнє» цього сповіщення (до нього дописується «📈 n» чи «📈 не вийшло»), force: не дивитись
 * на вимикач (меню, режим «Картинка»), rows: уже прочитаний журнал, ym: місяць підсумку, fromKey: початок імпорту за період, keys і max: свій набір
 * замість типового, tail: рядок під підписом останньої картинки }. → { n, err, skip, way, keys, caps: підписи графіків, які не вийшли }
 */
function tgPics_(ss, id, opt) {
  const out = { n: 0, err: '', skip: '', way: '', keys: [], caps: [] }, def = ntDef_(id);
  if (!def || !def.pics) return out;                                   // цьому сповіщенню графік не відповідає
  perfLap_('tg');                                                      // секундомір: до цього місця надсилався текст
  try {
    if (!tgReady_()) out.skip = 'Telegram не підключено';
    else if (!(opt && opt.force) && !ntPicOn_(id, ss)) out.skip = 'вимкнено';
    else if (PERF_ && Date.now() - PERF_.t0 > TGP_LATE_MS) out.err = 'запуск уже тривав понад ' + Math.round(TGP_LATE_MS / 60000) + ' хв: цього разу без графіків';
    else {
      SpreadsheetApp.flush();
      const ctx = tgpCtx_(ss, opt), got = [], max = opt && opt.max || def.pics, tail = opt && opt.tail ? '\n' + opt.tail : '';
      for (const k of opt && opt.keys || tgpKeys_(id, ctx)) {
        if (got.length >= max) break;
        const r = tgpPng_(ctx, k);
        if (r.blob) got.push(r); else if (r.err) { if (!out.err) out.err = 'графік ' + tgpName_(k) + ': ' + r.err; if (r.cap && out.caps.length < max) out.caps.push(r.cap); }
      }
      if (got.length) {
        if (tail) { const l = got[got.length - 1]; l.cap = (l.cap || l.title) + tail; }
        try { out.n = tgPhotos_(got); out.way = got[0].way; out.keys = got.map(x => x.key); }
        catch (e) { out.caps = got.map(x => x.icon + ' ' + (x.cap || x.title)); throw e; }
      } else if (out.caps.length && tail) out.caps[out.caps.length - 1] += tail;
      if (!got.length && !out.err) out.skip = TGP_NO_DATA;
    }
  } catch (e) { out.err = String(e && e.message || e).slice(0, 200); }
  try {
    if (out.n || out.err) {
      const dp = PropertiesService.getDocumentProperties(), now = Date.now(), prev = tgpLast_(dp);
      let bad = prev && prev.bad || null;                              // останній збій живе, доки це саме сповіщення не піде з графіком без помилок
      if (out.err) bad = { t: now, id: id, err: out.err.slice(0, 200) };
      else if (bad && bad.id === id) bad = null;
      dp.setProperty('tgp_last', JSON.stringify({ t: now, id: id, n: out.n, way: out.way, bad: bad }));
      if (opt && opt.mark) ntMark_(ss, id, opt.mark + (out.n ? ' · 📈 ' + out.n : ' · 📈 не вийшло'));
    }
  } catch (e) { /* позначка не критична */ }
  perfLap_('pic');
  return out;
}

/** Останні графіки: { t, id, n, way, bad: { t, id, err } | null } або null. bad: останній збій (і частковий). */
function tgpLast_(dp) { return jsonProp_(dp || PropertiesService.getDocumentProperties(), 'tgp_last'); }

/** Текст останнього збою за останні 2 доби: «дд.мм гг:хв (сповіщення): причина», інакше ''. */
function tgpBad_(l, tz) {
  const b = l && l.bad;
  if (!b || !b.err || Date.now() - Number(b.t || 0) > 48 * 3600 * 1000) return '';
  const d = ntDef_(b.id);
  return Utilities.formatDate(new Date(b.t), tz, 'dd.MM HH:mm') + (d ? ' (' + d.name + ')' : '') + ': ' + esc_(b.err);
}

/** Самоперевірка ранкового: графік не вийшов (за останні 2 доби) → рядок, інакше ''. */
function tgpIssue_(dp, tz) {
  const bad = tgpBad_(tgpLast_(dp), tz);
  return bad ? 'графік картинкою не вийшов ' + bad + '. Вимкнути: «' + NOTIFY_SHEET + '», колонка «' + NT_COLS[NT_PIC_COL - 1] + '»' : '';
}

/** Рядок «🩺 Стан таблиці». */
function tgpStatus_(dp, tz) {
  const l = tgpLast_(dp), where = 'вимикач: «' + NOTIFY_SHEET + '», колонка «' + NT_COLS[NT_PIC_COL - 1] + '»; перевірка: «🧰 Ще → 📨 Telegram зараз → 🖼 Графіки (перевірка)»';
  if (!l) return 'Графіки картинкою: ще не надсилались (' + where + ').';
  const d = ntDef_(l.id), at = Utilities.formatDate(new Date(l.t), tz, 'dd.MM HH:mm') + (d ? ', ' + d.name : ''), bad = tgpBad_(l, tz);
  return (l.n ? 'Графіки картинкою: останні ' + at + ': ' + l.n + ' шт. (' + (TGP_WAY_NAMES[l.way] || l.way) + ').' : 'Графіки картинкою: останнього разу (' + at + ') жодного.') +
    (bad ? ' ⚠️ Не вийшло ' + bad + ' (' + where + ').' : '');
}

/* ---------- меню ---------- */

/** Усі графіки одразу в Telegram, кожен окремо з підписом; у вікні: що надіслано, чого у вашій таблиці немає і що не вийшло. */
function telegramPicsNow() {
  const T = '🖼 Графіки в Telegram';
  if (!menuOk_(T)) return;
  const ss = SpreadsheetApp.getActive();
  if (!tgReady_()) { show_(T, ['⚠️ Telegram не підключено або модуль «📨 Telegram» вимкнено: «🚀 Підключення», кроки 2 і 5.']); return; }
  SpreadsheetApp.flush();
  const ctx = tgpCtx_(ss, {}), lines = [];
  let sent = 0;
  Object.keys(TGP_CHARTS).forEach(k => {
    const name = esc_(tgpName_(k)), r = tgpPng_(ctx, k, true);
    if (r.skip) { lines.push('○ ' + name + ': ' + esc_(r.why) + '.'); return; }
    const bad = Object.keys(r.errs || {}).map(w => TGP_WAY_NAMES[w] + ': ' + esc_(r.errs[w])).join('; ');
    if (!r.blob) { lines.push('⚠️ ' + name + ': картинку зняти не вдалося (' + (bad || esc_(r.err)) + ').'); return; }
    try { tgPhotos_([r]); sent++; lines.push('✓ ' + name + ': надіслано' + (r.way !== 'data' || bad ? ', спосіб «' + TGP_WAY_NAMES[r.way] + '»' + (bad ? ' (не вийшло: ' + bad + ')' : '') : '') + '.'); }
    catch (e) { lines.push('⚠️ ' + name + ': картинку знято, але Telegram не прийняв: ' + esc_(e.message)); }
  });
  show_(T, lines.concat(['', sent ? 'Надіслано ' + sent + '. Гляньте Telegram: чи читаються підписи й чи той вигляд. Тижневі й місячні графіки тут за минулий тиждень і минулий місяць.'
    : 'Жодного графіка не надіслано.', 'Що до якого сповіщення приходить: «' + NOTIFY_SHEET + '», підказка в заголовку колонки «' + NT_COLS[NT_PIC_COL - 1] + '».']));
}
