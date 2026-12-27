// Усі тести; код виходу 1, якщо хоч один набір упав (так GitHub Actions не пустить зламаний код у таблицю).
// Набори йдуть паралельно, стільки процесів, скільки ядер (фаза 1 оптимізації): кожен набір окремим процесом, як і раніше.
//   node test/run_all.js                 усі набори
//   node test/run_all.js regular mono    лише набори, у назві яких є ці слова
//   node test/run_all.js --jobs=1        по одному, як до паралельного запуску
//   MBS_NO_SNAPSHOT=1 node test/run_all.js   кожен тест збирає шаблон заново (без знімка шаблону з test/gasmock.js): повільніше, для звірки
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
const args = process.argv.slice(2), words = args.filter(a => a.indexOf('--') !== 0);
const cores = os.availableParallelism ? os.availableParallelism() : os.cpus().length;
const jobs = Math.max(1, Number((args.find(a => a.indexOf('--jobs=') === 0) || '').slice(7)) || Math.min(8, cores));
let files = fs.readdirSync(__dirname).filter(f => /^test_[^ ]*\.js$/.test(f)).sort();
if (words.length) files = files.filter(f => words.some(w => f.indexOf(w) >= 0));
if (!files.length) { console.log('Наборів за цими словами немає: ' + words.join(', ')); process.exit(1); }
// найдовші першими, щоб процеси були зайняті рівномірно
const SLOW = ['test_build.js', 'test_advisor.js', 'test_update.js', 'test_golden.js', 'test_connect.js', 'test_categorize.js'];
const queue = files.slice().sort((a, b) => (SLOW.indexOf(b) >= 0) - (SLOW.indexOf(a) >= 0) || (a < b ? -1 : 1));
const res = {}, t0 = Date.now(), LIMIT_MS = 10 * 60 * 1000;
let running = 0;

function next() {
  while (running < jobs && queue.length) {
    const f = queue.shift(), at = Date.now(), out = [], err = [];
    running++;
    const p = spawn(process.execPath, ['--max-semi-space-size=32', path.join(__dirname, f)], { stdio: ['ignore', 'pipe', 'pipe'] });
    const timer = setTimeout(() => { err.push(Buffer.from('\n⏱ набір ішов понад 10 хв: зупинено')); p.kill('SIGKILL'); }, LIMIT_MS);
    p.stdout.on('data', d => out.push(d)); p.stderr.on('data', d => err.push(d));
    p.on('close', code => {
      clearTimeout(timer);
      res[f] = { ok: code === 0, out: Buffer.concat(out).toString('utf8'), err: Buffer.concat(err).toString('utf8'), ms: Date.now() - at };
      running--;
      if (queue.length) next(); else if (!running) done();
    });
  }
}

function done() {
  let failed = 0;
  files.forEach(f => {
    const r = res[f], last = r.out.trim().split('\n').pop();
    if (r.ok) console.log('✓ ' + f + ': ' + last);
    else { failed++; console.log('✗ ' + f + '\n' + r.out.slice(-2000) + r.err.slice(-4000)); }
  });
  const sec = ms => (ms / 1000).toFixed(1).replace('.', ',') + ' с';
  const slow = files.slice().sort((a, b) => res[b].ms - res[a].ms).slice(0, 5).map(f => f.replace(/^test_|\.js$/g, '') + ' ' + sec(res[f].ms)).join(', ');
  console.log('\nЧас: ' + sec(Date.now() - t0) + ' (процесів: ' + Math.min(jobs, files.length) + '). Найповільніші: ' + slow + '.');
  console.log(failed ? failed + ' з ' + files.length + ' наборів упали' : 'Усі ' + files.length + ' наборів пройшли');
  process.exit(failed ? 1 : 0);
}

next();
