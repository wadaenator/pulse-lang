// Round 4 board build. Each run is one boot: the board runs one program once, keeps the result in RAM that
// survives a reboot, and restarts, so every run starts from fresh state. Three runs per program.
// E1-E3 replay recorded tables; E4 (the storm) is generated on the board with the same xorshift as the computer.
const ROUND = process.env.ROUND || 'r4b';
const fs = require('fs'), path = require('path');
const PULSE = path.join(__dirname, '..', '..', 'pulse'), { compile, toC } = require(PULSE + '/compiler.js'), targets = require(PULSE + '/targets.js');
const { ALL, trace, expected } = require('../harness/tasks'), { SIZE, STORM } = require('../harness/tasks4');
const ROOT = path.join(__dirname, '..'), OUT = path.join(__dirname, 'gen'), T = ALL.filter(t => t.r4), LANGS = ['pulse', 'c', 'python'], EXT = { pulse: 'pulse', c: 'c', python: 'py' };
fs.mkdirSync(OUT + '/c', { recursive: true }); fs.mkdirSync(OUT + '/mp', { recursive: true });
const sols = [];
for (const t of T) for (const lang of LANGS) sols.push({ model: 'reference', lang, task: t.id, src: fs.readFileSync(`${ROOT}/golden/${t.id}.${EXT[lang]}`, 'utf8') });
// EARLY=1: every Pulse program of the round plus golden_best in C and Pulse. BEST=1: only the hand-tuned programs in golden_best, an estimate of what the board can do
if (process.env.BEST) { sols.length = 0; for (const t of T) for (const lang of LANGS) sols.push({ model: 'best', lang, task: t.id, src: fs.readFileSync(`${ROOT}/golden_best/${t.id}.${EXT[lang]}`, 'utf8') }); }
else for (const f of fs.readdirSync(ROOT + '/logs')) {
  const mm = f.match(new RegExp('^' + ROUND + '-(haiku|sonnet|opus)-(pulse|c|python)\\.jsonl$')); if (!mm) continue; const [, model, lang] = mm;
  for (const l of fs.readFileSync(ROOT + '/logs/' + f, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse)) if (l.pass) {
    const snap = `${ROOT}/snapshots/${ROUND}-${model}-${lang}/${l.task}_try${l.attempt}.${EXT[lang]}`;
    sols.push({ model, lang, task: l.task, src: fs.readFileSync(fs.existsSync(snap) ? snap : l.file, 'utf8') });
  }
}
if (process.env.EARLY) { const keep = sols.filter(x => x.lang === 'pulse'); sols.length = 0; for (const t of T) for (const lang of LANGS) sols.push({ model: 'best', lang, task: t.id, src: fs.readFileSync(`${ROOT}/golden_best/${t.id}.${EXT[lang]}`, 'utf8') }); sols.push(...keep); }
// RANGE=1: the round's Pulse programs with only the ranges of the outside messages added ({:sample, v: 0..1048572}),
// built in fast mode, plus golden_plain (ordinary Pulse, my best design) and golden_best in C
const ranged = s => s.replace(/(on \{:(?:sample|block)[^}]*?), *(v|base)\}/g, (m, a, b) => `${a}, ${b}: 0..${b === 'v' ? 1048572 : 100000}}`);
if (process.env.RANGE) { const keep = sols.filter(x => x.lang === 'pulse').map(x => ({ ...x, src: ranged(x.src) })); sols.length = 0; for (const t of T) { sols.push({ model: 'best', lang: 'pulse', task: t.id, src: fs.readFileSync(`${ROOT}/golden_plain/${t.id}.pulse`, 'utf8') }, { model: 'best', lang: 'c', task: t.id, src: fs.readFileSync(`${ROOT}/golden_best/${t.id}.c`, 'utf8') }); } sols.push(...keep); }
// SKIP and ONLY (comma lists of model-lang-task, e.g. haiku-c-E4) split programs that do not fit in RAM together
{ const tag = s => `${s.model}-${s.lang}-${s.task}`, skip = (process.env.SKIP || '').split(',').filter(Boolean), only = (process.env.ONLY || '').split(',').filter(Boolean);
  const keep = sols.filter(s => !skip.includes(tag(s)) && (!only.length || only.includes(tag(s)))); sols.length = 0; sols.push(...keep); }
const TID = { E1: 1, E2: 2, E3: 3, E4: 4 };
// tables for E1-E3 (C): events once per task, wanted values per language
let tc = '#include <stdint.h>\n#include "tasks.h"\n', th = 'typedef struct { int32_t t; int8_t m; int32_t a[2]; } Ev;\ntypedef struct { int32_t t; int32_t v; } Want;\n';
for (const id of ['E1', 'E2', 'E3']) {
  const t0 = T.find(t => t.id === id).forLang('c'), ev = trace(t0);
  tc += `const Ev ev_${id}[${ev.length}] = {\n${ev.map(([tt, m, a]) => `{${Math.round(tt * 1000)},${t0.msgs.findIndex(x => x.name === m)},{${(a[0] || 0)},${(a[1] || 0)}}}`).join(',\n')}};\n`;
  th += `extern const Ev ev_${id}[${ev.length}];\n#define N_EV_${id} ${ev.length}\n`;
  if (id !== 'E2') for (const lang of ['c', 'pulse']) { const w = expected(T.find(t => t.id === id).forLang(lang));
    tc += `const Want want_${id}_${lang}[${w.length}] = {${w.map(([tt, , v]) => `{${Math.round(tt * 1000)},${v}}`).join(',')}};\n`; th += `extern const Want want_${id}_${lang}[${w.length}];\n#define N_WANT_${id} ${w.length}\n`; }
}
fs.writeFileSync(OUT + '/c/tasks.c', tc); fs.writeFileSync(OUT + '/c/tasks.h', th.replace(/(#define N_WANT_(E\d) \d+\n)(?=[\s\S]*#define N_WANT_\2)/g, ''));
const entries = []; let k = 0;
for (const s of sols.filter(s => s.lang !== 'python')) {
  const t = T.find(x => x.id === s.task).forLang(s.lang), n = `p${k++}`;
  if (s.lang === 'c') {
    const hdr = t.msgs.map((m, i) => `#define MSG_${m.name.toUpperCase()} ${i}`).concat(t.acts.map((a, i) => `#define ACT_${a.toUpperCase()} ${i}`)).join('\n');
    fs.writeFileSync(`${OUT}/c/${n}.c`, `#include <stdint.h>\n#include <stdlib.h>\n#include <string.h>\n${hdr}\n#define handle ${n}_handle\n#define core1_main ${n}_core1\nvoid handle(int msg, const int32_t *a, int32_t now);\nvoid core1_main(void);\nvoid act(int action, int32_t value);\nvoid bench_lock(void); void bench_unlock(void);\nuint32_t bench_time_us(void);\n#define main ${n}_unused_main\n/* ---- solution: ${s.model}, ${s.task} ---- */\n${s.src.replace(/#include\s+"bench\.h"/g, '')}\n`);
    entries.push({ n, s, kind: 'c' });
  } else {
    const prog = compile(s.src, { target: targets['rp2350-arm'], acts: t.acts, fast: !!process.env.RANGE });
    const hid = t.msgs.map(m => prog.handlers.find(h => h.m === m.name).id);
    const c = toC(prog, s.src).replace(/#define N_CORES 1/, '#define N_CORES 2');
    fs.writeFileSync(`${OUT}/c/${n}.c`, `#include <stdint.h>\nvoid act(int action, int32_t value);\nvoid bench_lock(void); void bench_unlock(void);\n#define PULSE_ACT(t, a, v) act((a), (v))\n#define PULSE_BEGIN() do { } while (0)\n#define PULSE_END(h) do { } while (0)\n${process.env.PLANNED ? '' : 'uint32_t bench_time_us(void);\n#define PULSE_NOW() ((int64_t)bench_time_us())\n'}#define PULSE_LOCK() bench_lock()\n#define PULSE_UNLOCK() bench_unlock()\n#define table table_${n}\n#define box_size box_size_${n}\n${c}\n#include "pulse_sched_mc.h"\nstatic const int HID[] = {${hid.join(',')}};\nvoid ${n}_reset(void) { sched_reset(); }\nvoid ${n}_post(int msg, const int32_t *a2, int64_t t) { i32 a[4] = { a2[0], a2[1], 0, 0 }; put_from(0, HID[msg], a, t); }\nvoid ${n}_adv(int core, int64_t T) { advance_core(core, T); }\n`);
    entries.push({ n, s, kind: 'pulse' });
  }
}
const key = (process.env.RANGE ? 'range' : '') + entries.map(e => e.s.lang[0] + e.s.model[0] + e.s.task).join('');
let hash = 2166136261; for (const ch of key) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619) >>> 0;
fs.writeFileSync(OUT + '/c/progs.h', `#include "tasks.h"\n${entries.map(e => e.kind === 'c' ? `void ${e.n}_handle(int, const int32_t *, int32_t); void ${e.n}_core1(void);` : `void ${e.n}_reset(void); void ${e.n}_post(int, const int32_t *, int64_t); void ${e.n}_adv(int, int64_t);`).join('\n')}
typedef struct { const char *lang, *model; int task; int32_t size; void (*handle)(int, const int32_t *, int32_t); void (*core1)(void); void (*reset)(void); void (*post)(int, const int32_t *, int64_t); void (*adv)(int, int64_t); } Prog;
static const Prog PROGS[] = {
${entries.map(e => { const sz = SIZE[e.s.task][e.s.lang], ti = TID[e.s.task]; return e.kind === 'c' ? `  {"c", "${e.s.model}", ${ti}, ${sz}, ${e.n}_handle, ${e.n}_core1, 0, 0, 0},` : `  {"pulse", "${e.s.model}", ${ti}, ${sz}, 0, 0, ${e.n}_reset, ${e.n}_post, ${e.n}_adv},`; }).join('\n')}
};
#define N_PROGS ${entries.length}
#define PROGS_KEY ${hash}u
static const int STORM_RATE[6] = {${STORM.map(s => s[0]).join(',')}}, STORM_MS[6] = {${STORM.map(s => s[1]).join(',')}};
`);
// MicroPython: solutions plus E1-E3 traces as bytes; E4 generated on the board
const mp = []; let j = 0;
for (const s of sols.filter(s => s.lang === 'python')) { const n = `s${j++}`; fs.writeFileSync(`${OUT}/mp/${n}.py`, 'act = lock = time_us = None\n' + s.src); mp.push([n, s.model, s.task, SIZE[s.task].python]); }
const hex = x => [...x].map(c => '\\x' + c.toString(16).padStart(2, '0')).join('');
for (const id of ['E1', 'E2', 'E3']) {
  const t = T.find(x => x.id === id).forLang('python'), ev = trace(t), b = Buffer.alloc(ev.length * 12);
  ev.forEach(([tt, m, a], i) => { b.writeInt32LE(Math.round(tt * 1000), i * 12); b.writeInt32LE(t.msgs.findIndex(x => x.name === m), i * 12 + 4); b.writeInt32LE(a[0] || 0, i * 12 + 8); });
  let extra = '';
  if (id !== 'E2') { const w = expected(t), wb = Buffer.alloc(w.length * 8); w.forEach(([tt, , v], i) => { wb.writeInt32LE(Math.round(tt * 1000), i * 8); wb.writeInt32LE(v, i * 8 + 4); }); extra = `NW = ${w.length}\nWANT = b'${hex(wb)}'\n`; }
  fs.writeFileSync(`${OUT}/mp/tr_${id}.py`, `N = ${ev.length}\nMSGS = ${JSON.stringify(t.msgs.map(m => m.name))}\nNF = ${JSON.stringify(t.msgs.map(m => m.fields.length))}\nACTS = ${JSON.stringify(t.acts)}\nEV = b'${hex(b)}'\n${extra}`);
}
fs.writeFileSync(`${OUT}/mp/tr_E4.py`, `MSGS = ["sample", "touch"]\nACTS = ["ack", "out"]\nSTORM = ${JSON.stringify(STORM)}\n`);
fs.writeFileSync(OUT + '/mp/progs.py', 'PROGS = ' + JSON.stringify(mp) + '\nKEY = "' + hash + '"\n');
fs.copyFileSync(__dirname + '/mp_main.py', OUT + '/mp/main.py');
const files = fs.readdirSync(OUT + '/mp').filter(f => f.endsWith('.py') && f !== 'manifest.py').sort();
fs.writeFileSync(OUT + '/mp/manifest.py', `include("$(PORT_DIR)/boards/manifest.py")\nfreeze(".", ${JSON.stringify(files).replace('[', '(').replace(']', ')')})\n`);
console.log(`C/Pulse programs: ${entries.length}  Python: ${mp.length}  key ${hash}`);
