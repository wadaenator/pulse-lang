// Tests for the language extension: bit operations, fns (bounded, no recursion) and delayed sends (timers).
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), assert = require('assert');
const dir = path.join(__dirname, '..'), { compile, toC } = require('../compiler'), { Runtime } = require('../runtime');
const src = fs.readFileSync(__dirname + '/ext.pulse', 'utf8'), prog = compile(src);
fs.writeFileSync(dir + '/ext.gen.c', toC(prog));
fs.writeFileSync(dir + '/ext_main.c', fs.readFileSync(dir + '/main.c', 'utf8').replace('#include "brain.gen.c"', '#include "ext.gen.c"'));
const H = Object.fromEntries(prog.handlers.map(h => [h.m, h.id]));
let x = 12345; const rnd = () => (x = Math.imul(x ^ (x << 13), 1) ^ (x >>> 17), x ^= x << 5, x | 0);
{ // C (both single-core schedulers) and JavaScript must act identically, timers included
  let acts = 0;
  for (const sched of ['pulse_sched.h', 'pulse_sched_scan.h']) {
    const exe = dir + '/ext_test_' + sched.replace(/\W/g, '');
    fs.writeFileSync(dir + '/ext_main_s.c', fs.readFileSync(dir + '/ext_main.c', 'utf8').replace('#include "pulse_sched.h"', `#include "${sched}"`));
    execFileSync('gcc', ['-std=gnu11', '-O2', '-Wall', '-Wextra', '-Werror', '-fwrapv', '-fsanitize=address,undefined', '-o', exe, dir + '/ext_main_s.c']);
    for (const seed of [1, 2, 3, 4]) {
      x = seed * 7919; const got = [], rt = new Runtime(prog, { onAct: (a, v, t) => got.push(`${t} ${a} ${v}`) }), inp = [];
      rt.post(H.start, [], 0); inp.push(`0 ${H.start} 0 0 0 0`);
      for (let t = 1000; t < 3e6; t += 1000 + ((rnd() >>> 0) % 9000)) {
        const r = (rnd() >>> 0) % 10, h = r < 2 ? H.job : r < 9 ? H.bits : H.start, v = r < 2 ? 0 : rnd();
        rt.post(h, h === H.bits ? [v] : [], t); inp.push(`${t} ${h} ${h === H.bits ? v : 0} 0 0 0`);
      }
      rt.advance(3e6 + 10e6);
      const c = execFileSync(exe, { input: inp.join('\n'), maxBuffer: 1e9 }).toString().trim().split('\n'); const tail = c.pop();
      assert.deepStrictEqual(c, got, `${sched} seed ${seed}`); assert.strictEqual(tail, `late ${rt.stats.late} dropped ${rt.stats.dropped}`);
      acts += got.length;
      const beats = got.filter(l => +l.split(' ')[1] === prog.outputs.findIndex(o => o.name === 'beat'));
      assert(beats.length > 1000, 'the heartbeat kept going: ' + beats.length);
    }
  }
  console.log(`ok  C (both schedulers) and JavaScript gave the same ${acts} actions, timers, fns and bit operations included`);
}
{ // the static bound holds for any input, with fn calls counted at their worst case
  const rt = new Runtime(prog); const top = prog.handlers.map(() => 0); let n = 0;
  for (; n < 3e5; n++) { const h = prog.handlers[n % prog.handlers.length]; rt.steps = 5; rt.out = []; rt.L.fill(0); h.params.forEach((_, i) => rt.L[i] = rnd()); rt.G[0] = rnd(); rt.G[1] = (rnd() >>> 0) % 60; h.run(rt.L, rt); assert(rt.steps <= h.steps); top[h.id] = Math.max(top[h.id], rt.steps); }
  console.log(`ok  ${n} random runs stayed inside the step bounds (${prog.handlers.map((h, i) => `${h.m} ${top[i]}/${h.steps}`).join(', ')})`);
}
{ // a bit operation means the same in C and JavaScript for awkward values
  const vals = [0, 1, -1, 31, 32, 33, -33, 2147483647, -2147483648, 0x55aa55aa | 0, 12345678];
  const ops = ['&', '|', '^', '<<', '>>'];
  let body = '', want = [];
  const js = { '&': (a, b) => a & b, '|': (a, b) => a | b, '^': (a, b) => a ^ b, '<<': (a, b) => a << (b & 31), '>>': (a, b) => a >> (b & 31) };
  for (const op of ops) for (const a of vals) for (const b of vals) want.push(js[op](a, b));
  const N = want.length, prog2 = compile(`output :r, to: log\nrt_process B, mailbox: 2, memory: 1.kb do\n  on {:go, a, b, k}, every: 1.ms, deadline: 1.s do\n    if k == 0 do\n      act :r, a & b\n    else\n      if k == 1 do\n        act :r, a | b\n      else\n        if k == 2 do\n          act :r, a ^ b\n        else\n          if k == 3 do\n            act :r, a << b\n          else\n            act :r, a >> b\n          end\n        end\n      end\n    end\n  end\nend\n`);
  fs.writeFileSync(dir + '/ext.gen.c', toC(prog2));
  execFileSync('gcc', ['-std=gnu11', '-O2', '-Wall', '-Wextra', '-Werror', '-fwrapv', '-fsanitize=address,undefined', '-o', dir + '/ext_bits', dir + '/ext_main.c']);
  let inp = [], t = 0; const got = [], rt = new Runtime(prog2, { onAct: (a, v) => got.push(v) });
  ops.forEach((op, k) => { for (const a of vals) for (const b of vals) { t += 2000; inp.push(`${t} 0 ${a} ${b} ${k} 0`); rt.post(0, [a, b, k], t); } });
  rt.advance(t + 1e7);
  const c = execFileSync(dir + '/ext_bits', { input: inp.join('\n') }).toString().trim().split('\n'); c.pop();
  assert.deepStrictEqual(got, want); assert.deepStrictEqual(c.map(l => +l.split(' ')[2]), want);
  console.log(`ok  ${N} bit operations on awkward values gave the same result in C and JavaScript`);
}
const bad = [
  ['recursion', 'fn f(a) do\n  return f(a - 1)\nend\n', /declared before it, so it cannot recurse/],
  ['mutual recursion', 'fn f(a) do\n  return g(a)\nend\nfn g(a) do\n  return f(a)\nend\n', /cannot recurse/],
  ['fn acts', 'output :r, to: log\nfn f(a) do\n  act :r, a\n  return a\nend\n', /a fn cannot act/],
  ['fn reads now', 'fn f(a) do\n  return a + now\nend\n', /cannot read now/],
  ['fn wrong count', 'fn f(a) do\n  return a\nend\nrt_process A, mailbox: 2, memory: 200.bytes do\n on {:x}, every: 1.s, deadline: 9.ms do\n  q = f(1, 2)\n end\nend', /takes 1 values/],
  ['circle without delay', 'rt_process A, mailbox: 2, memory: 200.bytes do\n on {:x}, every: 1.s, deadline: 9.ms do\n  send A, {:y}\n end\n on {:y}, deadline: 9.ms do\n  send A, {:y}\n end\nend', /circle/],
  ['timer too fast', 'rt_process A, mailbox: 2, memory: 1.kb do\n on {:x}, every: 1.s, deadline: 9.ms do\n  send A, {:y} after 1.us\n end\n on {:y}, deadline: 9.ms do\n  repeat 50 as i do\n   send A, {:y} after 1.us\n  end\n end\nend', /of the chip/]
];
const A0 = '\nrt_process Z, mailbox: 2, memory: 200.bytes do\n on {:z}, every: 1.s, deadline: 9.ms do\n  skip\n end\nend\n';
for (const [n, s, re] of bad) assert.throws(() => compile(/rt_process/.test(s) ? s : s + A0), e => re.test(e.message) || (console.log(n, '->', e.message), false), n);
compile('rt_process A, mailbox: 2, memory: 200.bytes do\n on {:x}, every: 1.s, deadline: 9.ms do\n  send A, {:y} after 5.ms\n end\n on {:y}, deadline: 9.ms do\n  send A, {:y} after 5.ms\n end\nend');
console.log(`ok  the compiler refused all ${bad.length} unsafe uses of fns and timers, and accepts a timer loop`);

{ // two cores: the two-core scheduler builds with timers and keeps a heartbeat on core 1 going
  const p2 = compile(src.replace('rt_process Watch, mailbox: 2, memory: 200.bytes do', 'rt_process Watch, mailbox: 2, memory: 200.bytes, core: 1 do'));
  fs.writeFileSync(dir + '/ext.gen.c', toC(p2));
  fs.writeFileSync(dir + '/ext_mc.c', `#include "ext.gen.c"
#include <stdio.h>
#define PULSE_ACT(t, act, v) printf("%lld %d %d\\n", (long long)(t), act, v)
#define PULSE_BEGIN() do { } while (0)
#define PULSE_END(h) do { (void)(h); } while (0)
#define PULSE_LOCK() do { } while (0)
#define PULSE_UNLOCK() do { } while (0)
#include "pulse_sched_mc.h"
int main(void) {
  static long long tt[64]; static int hh[64], n = 0; i32 a[4] = { 0 };
  while (n < 64 && scanf("%lld %d %*d %*d %*d %*d", &tt[n], &hh[n]) == 2) n++;
  int k = 0;
  for (int64_t T = 0; T < tt[n - 1] + 10000000; T += 100) {
    while (k < n && tt[k] <= T) { put_from(0, hh[k], a, tt[k]); k++; }
    for (int c = 0; c < 2; c++) advance_core(c, T);
  }
  return 0;
}
`);
  execFileSync('gcc', ['-std=gnu11', '-O2', '-Wall', '-Wextra', '-Werror', '-fwrapv', '-fsanitize=address,undefined', '-o', dir + '/ext_mc', dir + '/ext_mc.c']);
  const inp = [`0 ${H.start} 0 0 0 0`]; for (let t = 1e6; t <= 2e6; t += 5e5) inp.push(`${t} ${H.job} 0 0 0 0`);
  const out = execFileSync(dir + '/ext_mc', { input: inp.join('\n') }).toString().trim().split('\n').map(l => l.split(' ').map(Number));
  const beat = p2.outputs.findIndex(o => o.name === 'beat'), done = p2.outputs.findIndex(o => o.name === 'done');
  const beats = out.filter(r => r[1] === beat), dones = out.filter(r => r[1] === done);
  const gaps = beats.slice(1).map((r, i) => r[0] - beats[i][0]);
  assert(beats.length > 1000 && Math.min(...gaps) >= 10000 && Math.max(...gaps) <= 10200, `beats ${beats.length}, gaps ${Math.min(...gaps)}..${Math.max(...gaps)}`);
  assert.strictEqual(dones.length, 3);
  console.log(`ok  on two cores the heartbeat on core 1 ran ${beats.length} times, ${Math.min(...gaps)} to ${Math.max(...gaps)} µs apart, and core 0 finished its 3 chunked jobs`);
  fs.unlinkSync(dir + '/ext_mc.c');
}
{ // the same with PULSE_NOW: jobs end when they are really done; here the clock says 3 µs after the start. It with timers and keeps a heartbeat on core 1 going
  const p2 = compile(src.replace('rt_process Watch, mailbox: 2, memory: 200.bytes do', 'rt_process Watch, mailbox: 2, memory: 200.bytes, core: 1 do'));
  fs.writeFileSync(dir + '/ext.gen.c', toC(p2));
  fs.writeFileSync(dir + '/ext_mc.c', `#include "ext.gen.c"
#include <stdio.h>
#define PULSE_ACT(t, act, v) printf("%lld %d %d\\n", (long long)(t), act, v)
#define PULSE_BEGIN() do { } while (0)
#define PULSE_END(h) do { (void)(h); } while (0)
static long long simT;
#define PULSE_NOW() (simT + 3)
#define PULSE_LOCK() do { } while (0)
#define PULSE_UNLOCK() do { } while (0)
#include "pulse_sched_mc.h"
int main(void) {
  static long long tt[64]; static int hh[64], n = 0; i32 a[4] = { 0 };
  while (n < 64 && scanf("%lld %d %*d %*d %*d %*d", &tt[n], &hh[n]) == 2) n++;
  int k = 0;
  for (int64_t T = 0; T < tt[n - 1] + 10000000; T += 100) {
    while (k < n && tt[k] <= T) { put_from(0, hh[k], a, tt[k]); k++; }
    for (int c = 0; c < 2; c++) { simT = T; advance_core(c, T); }
  }
  return 0;
}
`);
  execFileSync('gcc', ['-std=gnu11', '-O2', '-Wall', '-Wextra', '-Werror', '-fwrapv', '-fsanitize=address,undefined', '-o', dir + '/ext_mc', dir + '/ext_mc.c']);
  const inp = [`0 ${H.start} 0 0 0 0`]; for (let t = 1e6; t <= 2e6; t += 5e5) inp.push(`${t} ${H.job} 0 0 0 0`);
  const out = execFileSync(dir + '/ext_mc', { input: inp.join('\n') }).toString().trim().split('\n').map(l => l.split(' ').map(Number));
  const beat = p2.outputs.findIndex(o => o.name === 'beat'), done = p2.outputs.findIndex(o => o.name === 'done');
  const beats = out.filter(r => r[1] === beat), dones = out.filter(r => r[1] === done);
  const gaps = beats.slice(1).map((r, i) => r[0] - beats[i][0]);
  assert(beats.length > 1000 && Math.min(...gaps) >= 10000 && Math.max(...gaps) <= 10200, `beats ${beats.length}, gaps ${Math.min(...gaps)}..${Math.max(...gaps)}`);
  assert.strictEqual(dones.length, 3);
  console.log(`ok  with early release (PULSE_NOW) the heartbeat on core 1 ran ${beats.length} times, ${Math.min(...gaps)} to ${Math.max(...gaps)} µs apart, and core 0 finished its 3 chunked jobs`);
  fs.unlinkSync(dir + '/ext_mc.c');
}
for (const f of ['ext.gen.c', 'ext_main.c', 'ext_main_s.c']) fs.unlinkSync(dir + '/' + f);
