#!/usr/bin/env node
// Benchmark harness: node run.js <task id> <pulse|c|python> <solution file>
// Checks one solution against its task and logs the attempt. At most 5 attempts per task.
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const { ALL: T, trace, expected } = require('./tasks');
const PULSE = require('path').join(__dirname, '..', '..'), MAX = 5;
const [id, lang, file] = process.argv.slice(2);
const task0 = T.find(t => t.id === id || t.name === id);
const task = task0 && task0.forLang ? task0.forLang(lang) : task0; // round 4 sizes the work per language
const say = s => process.stdout.write(s + '\n');
if (!task || !['pulse', 'c', 'python'].includes(lang) || !file) { say('usage: node run.js <task 01-12, R1-R5, D1-D2 or E1-E4> <pulse|c|python> <file>'); process.exit(2); }
const who = process.env.BENCH_AGENT || path.basename(process.cwd());
const logf = path.join(__dirname, '..', 'logs', who + '.jsonl');
const prior = fs.existsSync(logf) ? fs.readFileSync(logf, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse).filter(r => r.task === task.id && r.lang === lang) : [];
if (prior.some(r => r.pass)) { say(`Task ${task.id} already passed; no more attempts are counted.`); process.exit(0); }
if (prior.length >= MAX) { say(`No attempts left for task ${task.id} (${MAX} used).`); process.exit(1); }
const src = fs.readFileSync(file, 'utf8'), attempt = prior.length + 1;
const ev = trace(task), want = expected(task), resp = {}; for (const m of task.msgs) resp[m.name] = m.response;
const at = new Map(ev.map(e => [e[0], e[1]]));
let got = [], kind = 'ok', msg = '', notes = [];
const SLACK = task.mc && lang !== 'pulse' ? 20 : 0; // two-core C and Python run in real time on the computer: times are checked only roughly

function check() {
  if (task.verify) return task.verify(got, ev, SLACK);
  if (task.check === 'props') return task.props(ev, got);
  if (task.check === 'perAction') {
    for (const a of task.acts) {
      const W = want.filter(x => x[1] === a), G = got.filter(x => x[1] === a);
      for (let i = 0; i < Math.max(W.length, G.length); i++) {
        const w = W[i], g = G[i];
        if (!g) return `only ${G.length} ${a} actions, expected ${W.length}; the first missing one is ${a} ${w[2]} for the message at ${w[0]} ms`;
        if (!w) return `${G.length} ${a} actions, expected ${W.length}; the first extra one is ${a} ${g[2]} at ${g[0]} ms`;
        const lim = task.actFrom ? resp[task.actFrom[a]] : resp[at.get(w[0])];
        if (g[2] !== w[2]) return `${a} number ${i + 1}: expected value ${w[2]} for the message at ${w[0]} ms, got ${g[2]} at ${g[0]} ms`;
        if (g[0] < w[0] - 1e-9 || g[0] > w[0] + lim + SLACK) return `${a} number ${i + 1}: expected between ${w[0]} and ${w[0] + lim} ms${SLACK ? ` (${SLACK} ms extra allowed on the computer)` : ''}, came at ${g[0].toFixed(2)} ms`;
      }
    }
    return '';
  }
  for (let i = 0; i < Math.max(want.length, got.length); i++) {
    const w = want[i], g = got[i];
    if (!g) return `only ${got.length} actions, expected ${want.length}; the first missing one is ${w[1]} ${w[2]} at ${w[0]} ms`;
    if (!w) return `${got.length} actions, expected ${want.length}; the first extra one is ${g[1]} ${g[2]} at ${g[0]} ms`;
    const lim = resp[at.get(w[0])];
    if (g[1] !== w[1] || g[2] !== w[2]) return `action ${i + 1}: expected ${w[1]} ${w[2]} at ${w[0]} ms, got ${g[1]} ${g[2]} at ${g[0]} ms`;
    if (g[0] < w[0] - 1e-9 || g[0] > w[0] + lim + SLACK) return `action ${i + 1}: ${w[1]} ${w[2]} expected between ${w[0]} and ${w[0] + lim} ms${SLACK ? ` (${SLACK} ms extra allowed on the computer)` : ''}, came at ${g[0].toFixed(2)} ms`;
  }
  return '';
}
function mcHeader(task, r4) {
  const hdr = task.msgs.map((m, i) => `#define MSG_${m.name.toUpperCase()} ${i}`).concat(task.acts.map((a, i) => `#define ACT_${a.toUpperCase()} ${i}`)).join('\n');
  return `#include <stdint.h>\n${hdr}\n/* written by you */\nvoid handle(int msg, const int32_t *a, int32_t now); /* core 0, once per message, in arrival order; now in ms */\nvoid core1_main(void); /* core 1, started once before the first message; must never return */\n/* provided */\nvoid act(int action, int32_t value); /* from either core */\n${r4 ? '' : 'void bench_send(uint32_t v); /* put v in the other core\'s inbox (16 words); waits while it is full */\nint bench_recv(uint32_t *v); /* take the oldest word from this core\'s inbox: returns 1, or 0 if it is empty */\n'}void bench_lock(void); void bench_unlock(void); /* one lock shared by both cores */\nuint32_t bench_time_us(void); /* microseconds since the start */\n`;
}
const MC_DRIVER = `#define _GNU_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <time.h>
#include <pthread.h>
#include <unistd.h>
#include "bench.h"
static const struct { int64_t t; int m; int32_t a[3]; } EV[] = {
/*EV*/};
static pthread_mutex_t big = PTHREAD_MUTEX_INITIALIZER, rec = PTHREAD_MUTEX_INITIALIZER, box = PTHREAD_MUTEX_INITIALIZER;
static struct timespec t0; static int n_act; static struct { int64_t t; int a; int32_t v; } LOG[200000];
static uint32_t inbox[2][16]; static int in_r[2], in_w[2];
static __thread int me;
uint32_t bench_time_us(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return (uint32_t)((t.tv_sec - t0.tv_sec) * 1000000LL + (t.tv_nsec - t0.tv_nsec) / 1000); }
void act(int a, int32_t v) { pthread_mutex_lock(&rec); if (n_act < 200000) { LOG[n_act].t = bench_time_us(); LOG[n_act].a = a; LOG[n_act].v = v; n_act++; } pthread_mutex_unlock(&rec); }
void bench_lock(void) { pthread_mutex_lock(&big); } void bench_unlock(void) { pthread_mutex_unlock(&big); }
#ifndef R4
void bench_send(uint32_t v) { int o = 1 - me; for (;;) { pthread_mutex_lock(&box); if ((in_w[o] + 1) % 16 != in_r[o]) { inbox[o][in_w[o]] = v; in_w[o] = (in_w[o] + 1) % 16; pthread_mutex_unlock(&box); return; } pthread_mutex_unlock(&box); sched_yield(); } }
int bench_recv(uint32_t *v) { int r = 0; pthread_mutex_lock(&box); if (in_r[me] != in_w[me]) { *v = inbox[me][in_r[me]]; in_r[me] = (in_r[me] + 1) % 16; r = 1; } pthread_mutex_unlock(&box); if (!r) sched_yield(); return r; }
#endif
static void *c1(void *x) { (void)x; me = 1; core1_main(); fprintf(stderr, "core1_main returned, but it must run forever\\n"); fflush(stderr); _exit(3); }
int main(void) {
  clock_gettime(CLOCK_MONOTONIC, &t0); me = 0; pthread_t th; pthread_create(&th, 0, c1, 0);
  for (unsigned i = 0; i < sizeof EV / sizeof EV[0]; i++) { while ((int64_t)bench_time_us() < EV[i].t) { } int32_t a[3] = { EV[i].a[0], EV[i].a[1], EV[i].a[2] }; handle(EV[i].m, a, (int32_t)(EV[i].t / 1000)); }
  while ((int64_t)bench_time_us() < /*END*/) { pthread_mutex_lock(&rec); int n = n_act; pthread_mutex_unlock(&rec); if (n >= /*NWANT*/) { usleep(50000); break; } usleep(1000); }
  pthread_mutex_lock(&rec); for (int i = 0; i < n_act; i++) printf("%lld %d %d\\n", (long long)LOG[i].t, LOG[i].a, (int)LOG[i].v); fflush(stdout); pthread_mutex_unlock(&rec);
  _exit(0);
}
`;
const MC_PY = `import json, sys, time, _thread
sys.setswitchinterval(0.0002)
ACTS = /*ACTS*/
out = []; t0 = time.perf_counter(); rec = _thread.allocate_lock(); box = _thread.allocate_lock()
inbox = [[], []]; err = [None]
def time_us(): return int((time.perf_counter() - t0) * 1e6)
def act(name, value):
    if name not in ACTS: raise ValueError('unknown action %r' % (name,))
    if not isinstance(value, int) or isinstance(value, bool): raise TypeError('action value must be an int, got %r' % (value,))
    with rec: out.append((time_us() / 1000, name, value))
core1_id = [None]
def me(): return 1 if _thread.get_ident() == core1_id[0] else 0
def send(v):
    if not isinstance(v, int) or isinstance(v, bool): raise TypeError('send() takes an int, got %r' % (v,))
    o = 1 - me()
    while True:
        with box:
            if len(inbox[o]) < 16: inbox[o].append(v); return
        time.sleep(0)
def recv():
    with box:
        q = inbox[me()]
        if q: return q.pop(0)
    time.sleep(0)
    return None
lock = _thread.allocate_lock()
ns = {'act': act, 'send': send, 'recv': recv, 'lock': lock, 'time_us': time_us}
if /*R4*/: del ns['send'], ns['recv']
exec(compile(open(sys.argv[1]).read(), 'solution.py', 'exec'), ns)
if 'core1' not in ns or 'handle' not in ns: print(json.dumps([[], {}, 'the program must define both handle(msg, a, now) and core1()'])); sys.exit(0)
def run1():
    core1_id[0] = _thread.get_ident()
    try: ns['core1'](); err[0] = 'core1() returned, but it must run forever'
    except Exception as e: err[0] = 'core1() raised %s: %s' % (type(e).__name__, e)
_thread.start_new_thread(run1, ())
while core1_id[0] is None: time.sleep(0)
worst = {}; cnt = [0]
def tr(frame, ev, arg):
    frame.f_trace_opcodes = True
    if ev == 'opcode': cnt[0] += 1
    return tr
for t, m, a in json.load(open(sys.argv[2])):
    while time_us() < t * 1000: pass
    cnt[0] = 0; sys.settrace(tr)
    try: ns['handle'](m, tuple(a), int(t))
    except Exception as e:
        sys.settrace(None); print(json.dumps([[], {}, 'handle() raised %s: %s' % (type(e).__name__, e)])); sys.stdout.flush(); import os; os._exit(0)
    sys.settrace(None); worst[m] = max(worst.get(m, 0), cnt[0])
    if err[0]: break
end = /*END*/
while time.perf_counter() - t0 < end and not err[0]:
    with rec: n = len(out)
    if n >= /*NWANT*/: time.sleep(0.05); break
    time.sleep(0.001)
with rec: res = list(out)
print(json.dumps([res, worst, err[0]])); sys.stdout.flush()
import os; os._exit(0)
`;
// Slow library calls the chip's compilers insert for C code (each a call of tens to hundreds of cycles instead of one instruction)
function chipCalls(dir) {
  const TC = process.env.BENCH_TC || '/home/claude/tools/tc', out = [];
  const SLOW = { '__aeabi_ldivmod': '64-bit division or %', '__aeabi_uldivmod': 'unsigned 64-bit division or %', '__divdi3': '64-bit division', '__moddi3': '64-bit %', '__udivdi3': 'unsigned 64-bit division', '__umoddi3': 'unsigned 64-bit %', '__aeabi_lmul': '64-bit multiply', '__muldi3': '64-bit multiply' };
  for (const [core, gcc, flags] of [['Arm', 'xpack-arm-none-eabi-gcc-14.2.1-1.1/bin/arm-none-eabi-gcc', ['-mcpu=cortex-m33', '-mthumb', '-mfloat-abi=softfp']], ['RISC-V', 'xpack-riscv-none-elf-gcc-14.2.0-3/bin/riscv-none-elf-gcc', ['-march=rv32imac_zicsr_zifencei', '-mabi=ilp32']]]) {
    const cc = path.join(TC, gcc); if (!fs.existsSync(cc)) continue;
    try {
      execFileSync(cc, ['-std=c11', '-O2', ...flags, '-I', dir, '-c', dir + '/solution.c', '-o', dir + '/chip.o'], { stdio: 'pipe' });
      const und = execFileSync(cc.replace(/gcc$/, 'nm'), ['-u', dir + '/chip.o']).toString().split('\n').map(l => l.trim().split(/\s+/).pop()).filter(Boolean);
      const slow = und.filter(n => SLOW[n] || /^__(aeabi_[df]|add[sd]f3|sub[sd]f3|mul[sd]f3|div[sd]f3|fix|float)/.test(n));
      if (slow.length) out.push(`${core} core: the chip's compiler turns parts of this code into library calls (${slow.map(n => n + (SLOW[n] ? ' = ' + SLOW[n] : ' = floating point')).join(', ')}); each costs about 50 to 150 cycles instead of one instruction. Count how many run in one message.`);
    } catch (e) { out.push(`${core} core: the chip's compiler could not build this code: ${String(e.stderr).split('\n').find(l => /error/.test(l)) || 'unknown error'}`); }
  }
  if (!out.length) out.push('Arm and RISC-V cores: no slow library calls found.');
  return out;
}
try {
  if (lang === 'pulse') {
    delete require.cache[require.resolve(PULSE + '/compiler.js')];
    const { compile, PulseError } = require(PULSE + '/compiler.js'), targets = require(PULSE + '/targets.js'), { Runtime } = require(PULSE + '/runtime.js');
    let prog;
    try { prog = compile(src, { target: targets['rp2350-arm'], acts: task.acts }); }
    catch (e) { kind = e instanceof PulseError || e.name === 'PulseError' ? 'refused' : 'compile'; throw e; }
    const hid = {};
    for (const m of task.msgs) {
      const hs = prog.handlers.filter(h => h.m === m.name);
      if (hs.length !== 1) { kind = 'interface'; throw new Error(`the program needs exactly one handler for {:${m.name}, ${m.fields.join(', ')}}; it has ${hs.length}`); }
      const h = hs[0];
      if (h.params.length !== m.fields.length) { kind = 'interface'; throw new Error(`{:${m.name}} must have ${m.fields.length} fields (${m.fields.join(', ')}), not ${h.params.length}`); }
      if (h.deadline > m.response * 1000) { kind = 'interface'; throw new Error(`{:${m.name}} has a deadline of ${h.deadline / 1000} ms, but the task allows at most ${m.response} ms`); }
      hid[m.name] = h.id;
    }
    for (const h of prog.handlers) notes.push(`{:${h.m}}: the compiler bounds one run at ${h.worst.toFixed(1)} µs on the Arm core, plus waiting for other handlers; limit ${h.deadline / 1000} ms`);
    const rt = new Runtime(prog, { onAct: (a, v, t) => got.push([t / 1000, prog.acts[a], v]) });
    for (const [t, m, a] of ev) rt.post(hid[m], a.slice(), t * 1000);
    rt.advance((ev[ev.length - 1][0] + 10000) * 1000);
  } else {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bench-'));
    if (lang === 'c' && task.mc) {
      fs.writeFileSync(dir + '/bench.h', mcHeader(task, task.r4));
      const rows = ev.map(([t, m, a]) => `{${Math.round(t * 1000)},${task.msgs.findIndex(x => x.name === m)},{${a.concat([0, 0, 0]).slice(0, 3).join(',')}}}`).join(',\n');
      fs.writeFileSync(dir + '/driver.c', MC_DRIVER.replace('/*EV*/', rows).replace('/*NWANT*/', String(want.length)).replace('/*END*/', String(Math.round((ev[ev.length - 1][0] + Math.max(...task.msgs.map(m => m.response)) + 200) * 1000))));
      fs.copyFileSync(file, dir + '/solution.c');
      try { execFileSync('gcc', ['-std=c11', '-O1', '-g', '-Wall', '-fsanitize=thread', ...(task.r4 ? ['-DR4', '-Werror=implicit-function-declaration'] : []), '-I', dir, '-o', dir + '/t', dir + '/solution.c', dir + '/driver.c', '-lpthread'], { stdio: 'pipe' }); }
      catch (e) { kind = 'compile'; throw new Error(String(e.stderr).split('\n').filter(l => /error/.test(l)).slice(0, 6).join('\n') || 'compile failed'); }
      let out; try { out = execFileSync(dir + '/t', { timeout: 30000, stdio: 'pipe', maxBuffer: 64e6, env: { ...process.env, TSAN_OPTIONS: 'halt_on_error=1 exitcode=66 report_signal_unsafe=0' } }).toString(); }
      catch (e) { const err = String(e.stderr || ''); if (/ThreadSanitizer/.test(err)) { kind = 'race'; throw new Error('data race: both cores use the same memory without synchronisation.\n' + err.split('\n').filter(l => /WARNING|#0 |Previous|Location is|  (Write|Read) of/.test(l)).slice(0, 8).map(l => l.replace(/\/tmp\/bench-\w+\//g, '')).join('\n')); }
        kind = 'runtime'; throw new Error(e.signal === 'SIGTERM' ? 'timed out after 30 s' : err.split('\n').slice(-4).join('\n') || 'crashed'); }
      got = out.trim().split('\n').filter(Boolean).map(l => { const [t, a, v] = l.split(' ').map(Number); return [t / 1000, task.acts[a], v]; });
      notes.push(...chipCalls(dir));
    } else if (lang === 'c') {
      const hdr = task.msgs.map((m, i) => `#define MSG_${m.name.toUpperCase()} ${i}`).concat(task.acts.map((a, i) => `#define ACT_${a.toUpperCase()} ${i}`)).join('\n');
      fs.writeFileSync(dir + '/bench.h', `#include <stdint.h>\n${hdr}\nvoid act(int action, int32_t value);\nvoid handle(int msg, const int32_t *a, int32_t now);\n`);
      const rows = ev.map(([t, m, a]) => `{${t},${task.msgs.findIndex(x => x.name === m)},{${a.concat([0, 0, 0]).slice(0, 3).join(',')}}}`).join(',\n');
      fs.writeFileSync(dir + '/driver.c', `#include <stdio.h>\n#include "bench.h"\nstatic const struct { int32_t t; int m; int32_t a[3]; } EV[] = {\n${rows}};\nstatic int32_t cur;\nvoid act(int action, int32_t value) { printf("%d %d %d\\n", (int)cur, action, (int)value); }\nint main(void) { for (unsigned i = 0; i < sizeof EV / sizeof EV[0]; i++) { cur = EV[i].t; int32_t a[3] = { EV[i].a[0], EV[i].a[1], EV[i].a[2] }; handle(EV[i].m, a, cur); } return 0; }\n`);
      fs.copyFileSync(file, dir + '/solution.c');
      try { execFileSync('gcc', ['-std=c11', '-O1', '-Wall', '-fsanitize=address,undefined', '-fno-sanitize-recover=all', '-I', dir, '-o', dir + '/t', dir + '/solution.c', dir + '/driver.c'], { stdio: 'pipe' }); }
      catch (e) { kind = 'compile'; throw new Error(String(e.stderr).split('\n').filter(l => /error/.test(l)).slice(0, 6).join('\n') || 'compile failed'); }
      let out; try { out = execFileSync(dir + '/t', { timeout: 10000, stdio: 'pipe', maxBuffer: 64e6 }).toString(); }
      catch (e) { kind = 'runtime'; throw new Error(e.signal === 'SIGTERM' ? 'timed out after 10 s (an endless loop?)' : String(e.stderr).split('\n').filter(l => /runtime error|ERROR|SUMMARY/.test(l)).slice(0, 4).join('\n') || 'crashed'); }
      got = out.trim().split('\n').filter(Boolean).map(l => { const [t, a, v] = l.split(' ').map(Number); return [t, task.acts[a], v]; });
      notes.push(...chipCalls(dir));
    } else {
      if (/^\s*(import|from)\s/m.test(src)) { kind = 'interface'; throw new Error('imports are not allowed; use built-ins only'); }
      if (task.mc) {
        fs.writeFileSync(dir + '/ev.json', JSON.stringify(ev));
        fs.writeFileSync(dir + '/driver.py', MC_PY.replace('/*R4*/', task.r4 ? 'True' : 'False').replace('/*ACTS*/', JSON.stringify(task.acts)).replace('/*NWANT*/', String(want.length)).replace('/*END*/', String((ev[ev.length - 1][0] + Math.max(...task.msgs.map(m => m.response)) + 200) / 1000)));
        let out; try { out = execFileSync('python3', ['-I', dir + '/driver.py', path.resolve(file), dir + '/ev.json'], { timeout: 60000, stdio: 'pipe', maxBuffer: 64e6 }).toString(); }
        catch (e) { kind = 'runtime'; throw new Error(e.signal === 'SIGTERM' ? 'timed out after 60 s' : String(e.stderr).trim().split('\n').slice(-3).join('\n')); }
        const [o, worst, err] = JSON.parse(out); if (err) { kind = 'runtime'; throw new Error(err); } got = o;
        for (const m of task.msgs) if (worst[m.name] != null) { const est = worst[m.name] * 0.6 / 1000; notes.push(`handle() for {:${m.name}} on core 0: about ${worst[m.name]} bytecode steps in the slowest call, roughly ${est < 1 ? Math.round(est * 1000) + ' µs' : est.toFixed(1) + ' ms'} in MicroPython on the chip (an estimate, within about a factor of 2); limit ${m.response} ms${est > m.response / 2 ? '  <-- WARNING: too close to the limit or over it' : ''}`); }
        if (worst.core1 != null) notes.push(`core1(): about ${worst.core1} bytecode steps per received item on average, roughly ${(worst.core1 * 0.6 / 1000).toFixed(2)} ms each in MicroPython`);
      } else {
      fs.writeFileSync(dir + '/ev.json', JSON.stringify(ev));
      fs.writeFileSync(dir + '/driver.py', `import json, sys\nACTS = ${JSON.stringify(task.acts)}\nout = []\ncur = [0]\ndef act(name, value):\n    if name not in ACTS: raise ValueError('unknown action %r' % (name,))\n    if not isinstance(value, int) or isinstance(value, bool): raise TypeError('action value must be an int, got %r' % (value,))\n    out.append((cur[0], name, value))\nns = {'act': act}\nexec(compile(open(sys.argv[1]).read(), 'solution.py', 'exec'), ns)\ncnt = [0]\ndef tr(frame, ev, arg):\n    frame.f_trace_opcodes = True\n    if ev == 'opcode': cnt[0] += 1\n    return tr\nworst = {}\nfor t, m, a in json.load(open(sys.argv[2])):\n    cur[0] = t\n    cnt[0] = 0\n    sys.settrace(tr)\n    ns['handle'](m, tuple(a), t)\n    sys.settrace(None)\n    worst[m] = max(worst.get(m, 0), cnt[0])\nprint(json.dumps([out, worst]))\n`);
      let out; try { out = execFileSync('python3', ['-I', dir + '/driver.py', path.resolve(file), dir + '/ev.json'], { timeout: 20000, stdio: 'pipe', maxBuffer: 64e6 }).toString(); }
      catch (e) { kind = 'runtime'; throw new Error(e.signal === 'SIGTERM' ? 'timed out after 20 s (an endless loop?)' : String(e.stderr).trim().split('\n').slice(-3).join('\n')); }
      const [o, worst] = JSON.parse(out); got = o;
      for (const m of task.msgs) if (worst[m.name] != null) { const est = worst[m.name] * 0.6 / 1000; notes.push(`{:${m.name}}: about ${worst[m.name]} bytecode steps in the slowest message, roughly ${est < 1 ? Math.round(est * 1000) + ' µs' : est.toFixed(1) + ' ms'} in MicroPython on the chip (an estimate, within about a factor of 2; built-ins such as sorted() count as one step); limit ${m.response} ms${est > m.response / 2 ? '  <-- WARNING: too close to the limit or over it' : ''}`); }
      }
    }
  }
  msg = check() || ""; if (msg) kind = "wrong";
} catch (e) { msg = (e && e.message) || String(e); if (kind === 'ok') kind = 'runtime'; }
const pass = kind === 'ok';
fs.appendFileSync(logf, JSON.stringify({ when: new Date().toISOString(), task: task.id, lang, attempt, pass, kind, msg: msg.slice(0, 400), notes, bytes: Buffer.byteLength(src), file: path.resolve(file) }) + '\n');
fs.mkdirSync(path.join(__dirname, '..', 'snapshots', who), { recursive: true });
fs.writeFileSync(path.join(__dirname, '..', 'snapshots', who, `${task.id}_try${attempt}${path.extname(file)}`), src);
say(pass ? `PASS: task ${task.id} (${task.name}), attempt ${attempt} of ${MAX}. ${task.verify ? (task.lastReport || 'All rules met.') : want.length + ' actions matched.'}` : `FAIL (${kind}): task ${task.id}, attempt ${attempt} of ${MAX}; ${MAX - attempt} left.\n${msg}`);
if (notes.length) say('Timing on the chip (the test above checks behaviour only):\n' + notes.map(n => '- ' + n).join('\n'));
process.exit(pass ? 0 : 1);
