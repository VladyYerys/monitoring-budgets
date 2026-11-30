// Причина «з ліміту» сама (версія 0.5.15, крок 40): ваша звичка, кредит, категорії, велика сума, «чорна діра», «Не вистачило до зарплати»;
// лише порожня H; рядок, куди скрипт уже ставив, вдруге не чіпає; «Налаштування» B37, B38. Дані вигадані.
const assert = require('assert'), vm = require('vm');
const { makeEnv } = require('./gasmock');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const K = (c, s) => vm.runInContext(s, c);

function setup() {
  const env = makeEnv({});
  env.ss.insertSheet('Аркуш1');
  env.ctx.setupTemplate();
  return env;
}
const day = (env, d) => env.Utilities.formatDate(new Date(Date.now() + (d || 0) * 86400000), 'Europe/Kiev', 'yyyy-MM-dd');
const LIST = ['🚨 Непередбачене / терміново', '📅 Не вистачило до зарплати', '🛒 Імпульс / не втримався', '📦 Планова велика покупка', '🏥 Здоров\'я',
  '🛠️ Ремонт / поломка', '🎁 Подарунки / свята', '✈️ Відпочинок', '💳 Платіж за кредитом / розстрочкою', 'Інше'];
const row = o => Object.assign({ row: 100, key: '2026-11-20', b: 500, c: 'Продукти', d: '', e: '✅ факт', f: '', h: '', w: 500, bank: ['', '', '', '', '', ''], ord: '', blank: false }, o);

t('ієрархія: звичка, кредит, категорія, велика сума, «чорна діра», решта: «Не вистачило до зарплати»; причини шукаються в списку за словом', () => {
  const c = setup().ctx, types = { 'Кредит / розстрочка': 'Борги', 'Повернення боргу': 'Борги' }, holes = { 'Кава та перекуси': '☕ Кава та перекуси', 'Підписки': '🔁 Підписки' };
  const cx = o => Object.assign({ list: LIST, types: types, holes: holes, learned: {}, big: 6000 }, o || {});
  const R = (o, x) => c.reasonFor_(row(o), cx(x));
  assert.strictEqual(R({}), '📅 Не вистачило до зарплати');
  assert.strictEqual(R({ c: 'Кредит / розстрочка', b: 9000 }), '💳 Платіж за кредитом / розстрочкою', 'кредит раніше за велику суму');
  assert.strictEqual(R({ c: 'Повернення боргу' }), '💳 Платіж за кредитом / розстрочкою');
  assert.strictEqual(R({ c: 'Здоров\'я й аптека' }), '🏥 Здоров\'я');
  assert.strictEqual(R({ c: 'Подарунки' }), '🎁 Подарунки / свята');
  assert.strictEqual(R({ c: 'Подорожі' }), '✈️ Відпочинок');
  assert.strictEqual(R({ c: 'Техніка', b: 6000 }), '📦 Планова велика покупка', 'від порогу');
  assert.strictEqual(R({ c: 'Техніка', b: 5999 }), '📅 Не вистачило до зарплати');
  assert.strictEqual(R({ c: 'Техніка', b: 9000 }, { big: 0 }), '📅 Не вистачило до зарплати', 'порогу немає (надходжень ще не було)');
  assert.strictEqual(R({ c: 'Кава та перекуси', b: 90 }), '🛒 Імпульс / не втримався');
  assert.strictEqual(R({ c: 'Продукти', f: '🛒 Дрібні імпульсивні покупки' }), '🛒 Імпульс / не втримався', '«чорна діра» вручну (F)');
  assert.strictEqual(R({ c: 'Підписки' }), '📅 Не вистачило до зарплати', 'підписка: не імпульс');
  const shop = { bank: ['m1', 'MEBLIMAX', -500, 5712, '', ''] };
  assert.strictEqual(R(Object.assign({ c: 'Кава та перекуси' }, shop), { learned: { meblimax: '🚨 Непередбачене / терміново' } }), '🚨 Непередбачене / терміново', 'звичка найперша');
  assert.strictEqual(R({ c: 'Здоров\'я й аптека' }, { list: ['🏥 Лікування й здоров\'я', 'Мої гроші скінчились до зарплати'] }), '🏥 Лікування й здоров\'я', 'перейменована причина за словом');
  assert.strictEqual(R({ c: 'Подорожі' }, { list: ['Мої гроші скінчились до зарплати'] }), 'Мої гроші скінчились до зарплати', '«Відпочинку» немає: наступна сходинка');
  assert.strictEqual(R({ c: 'Подорожі' }, { list: ['Інше'] }), '', 'нічого схожого в списку: порожньо (лишається помаранчевою)');
});

t('звичка: тричі той самий магазин з тією ж причиною (≥ 80 %); те, що поставив скрипт і ви не змінили, не рахується', () => {
  const c = setup().ctx;
  const r = (i, h, desc) => row({ row: 10 + i, h: h, bank: ['b' + i, desc || 'АЗС ТЕСТ 12', -500, 5541, '', ''] });
  let m = c.reasonLearn_([r(1, 'A'), r(2, 'A'), r(3, 'A')], {});
  assert.strictEqual(JSON.stringify(m), JSON.stringify({ 'азс тест': 'A' }));
  assert.strictEqual(JSON.stringify(c.reasonLearn_([r(1, 'A'), r(2, 'A')], {})), '{}', 'двічі мало');
  assert.strictEqual(JSON.stringify(c.reasonLearn_([r(1, 'A'), r(2, 'A'), r(3, 'A'), r(4, 'B')], {})), '{}', '3 з 4: менше 80 %');
  assert.strictEqual(JSON.stringify(c.reasonLearn_([r(1, 'A'), r(2, 'A'), r(3, 'A')], { 'b:b3': 'A' })), '{}', 'третю поставив скрипт');
  assert.strictEqual(JSON.stringify(c.reasonLearn_([r(1, 'A'), r(2, 'A'), r(3, 'A')], { 'b:b3': 'B' })), JSON.stringify({ 'азс тест': 'A' }), 'скрипт поставив B, ви виправили на A: ваша');
  assert.strictEqual(c.reasonShop_(row({ d: 'ремонт пральної · майстер' })), 'ремонт пральної');
});

t('у журналі: лише порожня H і лише факти з ліміту за 40 днів; поріг 15 % надходжень у «мої» бюджетного місяця чи сума з B38; зітерли: не повертається; B37 «ні»: нічого', () => {
  const env = setup(), c = env.ctx, j = env.ss.getSheetByName('Журнал'), set = env.ss.getSheetByName('Налаштування'), D = x => env.Utilities.parseDate(x, 'Europe/Kiev', 'yyyy-MM-dd');
  assert.strictEqual(set.getRange('A37').getValue(), K(c, 'REASONS_AUTO_LABEL')); assert.strictEqual(set.getRange('B37').getValue(), 'так'); assert.strictEqual(set.getRange('B38').getValue(), 0);
  const k = day(env, -2), q = D(day(env, -2).slice(0, 7) + '-01');
  // A дата, B сума, C категорія, D коментар, E статус; H причина; Q бюджетний місяць, S надходження в «мої», W з ліміту (формул мок не рахує: значення)
  const put = (r, v) => { j.getRange(r, 1, 1, 8).setValues([[D(v[0]), v[1], v[2], v[3], v[4], '', '', v[5] || '']]); j.getRange(r, 17).setValue(q); j.getRange(r, 19).setValue(v[6] || 0);
    j.getRange(r, 23).setValue(v[7] || 0); j.getRange(r, 31).setValue(String(1000 + r)); };
  put(5, [k, 40000, 'Зарплата', 'зарплата', '✅ факт', '', 40000, 0]);
  put(6, [k, 7000, 'Техніка', 'ноутбук', '✅ факт', '', 0, 3000]);                // 15 % від 40 000 = 6 000: велика
  put(7, [k, 300, 'Продукти', 'хліб', '✅ факт', '', 0, 300]);
  put(8, [k, 500, 'Продукти', 'моя причина', '✅ факт', '🚨 Непередбачене / терміново', 0, 500]);
  put(9, [k, 200, 'Продукти', 'не з ліміту', '✅ факт', '', 0, 0]);
  put(10, [k, 900, 'Продукти', 'чернетка', '🏦 чернетка', '', 0, 900]);
  put(11, [day(env, -60), 900, 'Продукти', 'давно', '✅ факт', '', 0, 900]);
  assert.strictEqual(c.reasonsSync_(env.ss), 2);
  const H = r => j.getRange(r, 8).getValue();
  assert.strictEqual(H(6), '📦 Планова велика покупка'); assert.strictEqual(H(7), '📅 Не вистачило до зарплати');
  assert.strictEqual(H(8), '🚨 Непередбачене / терміново', 'ваша не змінюється');
  assert.ok(!H(9) && !H(10) && !H(11), 'не з ліміту, чернетка, давніше 40 днів: ні');
  j.getRange(7, 8).setValue('');
  assert.strictEqual(c.reasonsSync_(env.ss), 0); assert.strictEqual(H(7), '', 'зітерли: так і лишається');
  set.getRange('B38').setValue(8000); j.getRange(6, 8).setValue(''); j.getRange(6, 31).setValue('2006');
  c.reasonsSync_(env.ss);
  assert.strictEqual(H(6), '📅 Не вистачило до зарплати', 'поріг з «Налаштувань»: 8 000');
  set.getRange('B37').setValue('ні'); j.getRange(12, 1, 1, 5).setValues([[D(k), 100, 'Продукти', 'ще', '✅ факт']]); j.getRange(12, 23).setValue(100); j.getRange(12, 31).setValue('2012');
  assert.strictEqual(c.reasonsSync_(env.ss), 0); assert.strictEqual(H(12), '');
  // модуль «💳 Кредитний ліміт» вимкнено: нічого
  set.getRange('B37').setValue('так');
  K(c, 'MODS_CACHE_ = { credit: false }');
  assert.strictEqual(c.reasonsSync_(env.ss), 0);
});

t('крок 40 на старій таблиці: рядки B37, B38 на «Налаштуваннях»; крок зроблено', () => {
  const env = setup(), c = env.ctx, set = env.ss.getSheetByName('Налаштування');
  set.getRange('A37:C38').setValues([['', '', ''], ['', '', '']]);
  env.docProps.setProperty('schema_v', '39');
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 40).done(env.ss), false);
  assert.strictEqual(c.schemaTick_(env.ss), true);
  assert.strictEqual(set.getRange('B37').getValue(), 'так'); assert.ok(/15 %/.test(set.getRange('A38').getValue()));
  assert.strictEqual(K(c, 'STEPS').find(x => x.v === 40).done(env.ss), true);
});

console.log(n + ' tests passed');
