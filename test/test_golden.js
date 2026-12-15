// Страховка «цифри ті самі» (фаза 0 оптимізації, 0.5.22). Великий вигаданий журнал проходить етапи, як у справжній таблиці (порядок,
// плани, імпорт, запуск після правки, ранковий Telegram, ваші правки), і після кожного етапу відбиток усіх аркушів і властивостей
// має збігтися з еталоном test/golden/big.json. Оптимізація не має змінити жодного значення: якщо цей тест упав, вона щось змінила.
// Поведінку змінено навмисно (нова функція, нова формула): UPDATE_GOLDEN=1 node test/test_golden.js і перегляньте, що саме змінилось
// (GOLDEN_DUMP=папка зберігає повний вміст аркушів після кожного етапу: порівняйте дві папки, до і після).
const assert = require('assert'), fs = require('fs'), path = require('path');
const kit = require('./perfkit');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const FILE = path.join(__dirname, 'golden', 'big.json'), DUMP = process.env.GOLDEN_DUMP || '';

function run() {
  const b = kit.bigEnv(), out = { rows: b.rows, stages: [] };
  const take = (name, info) => {
    out.stages.push({ name: name, info: info || {}, d: kit.digest(b.env) });
    if (DUMP) b.ss.getSheets().forEach(sh => { fs.mkdirSync(DUMP, { recursive: true }); fs.writeFileSync(path.join(DUMP, name.split(' ')[0] + '_' + sh.getName().replace(/[^\wа-яіїєґ]+/gi, '_') + '.txt'), kit.dump(b.env, sh.getName())); });
  };
  take('0 початок');
  kit.SCENARIO.forEach(s => { const info = s.run(b); kit.recalc(b.env); take(s.name, info); });
  return out;
}

const got = run();
if (process.env.UPDATE_GOLDEN) { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(got, null, 1) + '\n'); console.log('еталон оновлено: ' + FILE); }
const want = JSON.parse(fs.readFileSync(FILE, 'utf8'));

t('сценарій змістовний: ≈ 1 000 рядків, плани з правил, імпорт з планом, накопиченням і поверненням, ранковий текст, ваші правки', () => {
  const s = name => got.stages.find(x => x.name.indexOf(name) > 0).info;
  assert.ok(got.rows >= 900 && got.rows <= 1400, 'рядків ' + got.rows);
  assert.ok(s('плани').added >= 8, JSON.stringify(s('плани')));
  const i = s('імпорт з банку');
  assert.ok(i.drafts >= 9 && i.facts >= 3 && i.plans >= 1 && i.saves >= 1 && i.refunds >= 1, JSON.stringify(i));
  assert.strictEqual(s('імпорт без нових').drafts, 0, 'повторний імпорт без нових');
  assert.ok(s('ранковий').ok === true && s('ранковий').len > 300, JSON.stringify(s('ранковий')));
  assert.ok(s('ваші правки').plan && s('ваші правки').draft, JSON.stringify(s('ваші правки')));
});

t('цифри ті самі: після кожного етапу значення, формули, примітки всіх аркушів і властивості збігаються з еталоном', () => {
  const diff = [];
  assert.strictEqual(got.rows, want.rows, 'рядків у журналі');
  assert.strictEqual(got.stages.length, want.stages.length, 'етапів');
  got.stages.forEach((g, k) => {
    const w = want.stages[k];
    if (g.name !== w.name) { diff.push('етап ' + k + ': «' + g.name + '» замість «' + w.name + '»'); return; }
    if (JSON.stringify(g.info) !== JSON.stringify(w.info)) diff.push('«' + g.name + '»: підсумок ' + JSON.stringify(g.info) + ', в еталоні ' + JSON.stringify(w.info));
    const names = Object.keys(Object.assign({}, w.d.sheets, g.d.sheets));
    names.forEach(nm => {
      const a = g.d.sheets[nm], e = w.d.sheets[nm];
      if (!a || !e) { diff.push('«' + g.name + '», аркуш «' + nm + '»: ' + (a ? 'зайвий' : 'зник')); return; }
      const what = [a.v !== e.v ? 'значення' : '', a.f !== e.f ? 'формули' : '', a.notes !== e.notes ? 'примітки' : ''].filter(Boolean);
      if (what.length) diff.push('«' + g.name + '», аркуш «' + nm + '»: інші ' + what.join(', ') + ' (клітинок ' + a.n + ', в еталоні ' + e.n + ')');
    });
    if (g.d.order !== w.d.order) diff.push('«' + g.name + '»: інший порядок вкладок');
    if (g.d.props !== w.d.props) diff.push('«' + g.name + '»: інші властивості документа чи користувача');
  });
  assert.strictEqual(diff.length, 0, 'розійшлося з еталоном (' + diff.length + '):\n  ' + diff.slice(0, 12).join('\n  ') +
    '\nЯкщо зміну зроблено навмисно: UPDATE_GOLDEN=1 node test/test_golden.js');
});

console.log(n + ' tests passed');
