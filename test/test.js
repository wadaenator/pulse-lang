const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), assert = require('assert');
const dir = path.join(__dirname, '..'), { compile, toC } = require('../compiler'), { Runtime } = require('../runtime'), { World } = require('../world');
const src = fs.readFileSync(dir + '/brain.pulse', 'utf8'), prog = compile(src);
fs.writeFileSync(dir + '/brain.gen.c', toC(prog));
execFileSync('gcc', ['-std=gnu11', '-O2', '-Wall', '-Wextra', '-Werror', '-fwrapv', '-fsanitize=address,undefined', '-o', dir + '/cat_test', dir + '/main.c']);
let acts = 0;
for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) { // C and JavaScript must act identically
  const w = new World(prog, { Runtime, policy: 'deadline', seed, trace: true }); while (!w.dead && w.ms < 60000) w.step(); w.rt.advance(w.ms * 1000 + 10e6);
  const inp = w.trace.filter(x => x[0] === 'in').map(x => [x[1], x[2], x[3] || 0, x[4] || 0, x[5] || 0, x[6] || 0].join(' ')).join('\n');
  const want = w.trace.filter(x => x[0] === 'act').map(x => x.slice(1).join(' ')); acts += want.length;
  const got = execFileSync(dir + '/cat_test', { input: inp, maxBuffer: 1e9 }).toString().trim().split('\n'); const tail = got.pop();
  assert.deepStrictEqual(got, want); assert.strictEqual(tail, `late ${w.rt.stats.late} dropped ${w.rt.stats.dropped}`);
}
console.log(`ok  C and JavaScript gave the same ${acts} actions at the same microsecond`);
{ // the static bound must hold for random input: run any handler with any values
  const rt = new Runtime(prog); let n = 0; const top = prog.handlers.map(() => 0); let x = 7; const rnd = () => (x = Math.imul(x, 1103515245) + 12345 | 0);
  for (; n < 1e6; n++) { const h = prog.handlers[n % prog.handlers.length]; rt.now = (rt.now + (rnd() >>> 28)) | 0; rt.steps = 5; rt.out = []; rt.L.fill(0); h.params.forEach((_, i) => rt.L[i] = n & 8 ? rnd() : (rnd() >>> 8) % 300); (h.runLate && n & 16 ? h.runLate : h.run)(rt.L, rt); assert(rt.steps <= h.steps); assert(rt.out.length <= h.maxOut); top[h.id] = Math.max(top[h.id], rt.steps); }
  console.log(`ok  ${n} random runs stayed inside the step bounds (${prog.handlers.map((h, i) => `${h.m} ${top[i]}/${h.steps}`).join(', ')})`);
}
const bad = [
  ['endless loop', 'rt_process A, mailbox: 2, memory: 200.bytes do\n on {:x}, every: 1.s, deadline: 9.ms do\n while 1 do\n end\n end\nend', /no upper limit/],
  ['computed repeat', 'rt_process A, mailbox: 2, memory: 200.bytes do\n on {:x, n}, every: 1.s, deadline: 9.ms do\n repeat n as i do\n skip\n end\n end\nend', /fixed number/],
  ['message circle', 'rt_process A, mailbox: 2, memory: 200.bytes do\n on {:x}, every: 1.s, deadline: 9.ms do\n send B, {:y}\n end\nend\nrt_process B, mailbox: 2, memory: 200.bytes do\n on {:y}, deadline: 9.ms do\n send A, {:x}\n end\nend', /circle/],
  ['no deadline', 'rt_process A, mailbox: 2, memory: 200.bytes do\n on {:x}, every: 1.s do\n skip\n end\nend', /needs a deadline/],
  ['no mailbox', 'rt_process A, memory: 200.bytes do\nend', /mailbox/],
  ['too much memory', 'rt_process A, mailbox: 2, memory: 90.bytes do\n state m[9] = 0\n on {:x}, every: 1.s, deadline: 9.ms do\n skip\n end\nend', /needs 116 bytes/],
  ['impossible deadline', src.replace('repeat 20', 'repeat 200'), /but its deadline is 5 ms/],
  ['overloaded chip', src.replace('repeat 20', 'repeat 25'), /of the chip/],
  ['unknown message', src.replace('{:look, where}\n', '{:lok, where}\n'), /does not handle/],
  ['unknown name', src.replace('energy = level', 'energy = levl'), /no value here/]
];
for (const [n, s, re] of bad) assert.throws(() => compile(s), e => re.test(e.message) || (console.log(n, '->', e.message), false), n);
console.log(`ok  the compiler refused all ${bad.length} unsafe programs`);
{ // chip profiles: the bound must cover every measured worst case, and the interrupt allowance must be able to reject a program
  const targets = require('../targets');
  // board measurements with the cost table (2026-12-24): loom, escape, go, look, body, mouse, patch
  const hw = { 'rp2350-riscv': [128, 38, 30, 16, 9, 36, 574], 'rp2350-riscv-fast': [95, 37, 27, 17, 8, 36, 498],
               'rp2350-arm': [157, 43, 41, 18, 8, 46, 529], 'rp2350-arm-fast': [108, 39, 36, 13, 2, 41, 482],
               'esp32': [231, 72, 60, 27, 20, 78, 962] };
  for (const k in hw) { const T = targets[k], p = compile(src, { target: T }); p.handlers.forEach((h, i) => assert(h.steps * T.cyclesPerStep >= hw[k][i], `${k} ${h.m}: bound ${h.steps * T.cyclesPerStep} < measured ${hw[k][i]}`)); }
  const tight = src.replace('deadline: 5.ms do\n    if rate', 'deadline: 25.us do\n    if rate');
  const noIrq = { ...targets['rp2350-riscv'], interruptCycles: 0 };
  compile(tight, { target: noIrq });
  assert.throws(() => compile(tight, { target: targets['rp2350-riscv'] }), /interrupts can add/);
  console.log('ok  chip profiles bound all 35 handlers measured on the boards; the interrupt allowance rejects a 25 us reflex deadline that passes without it');
  // dispatch cost measured on the board (2026-12-29) for 0 to 62 waiting messages; the allowance must cover each
  const disp = { 'rp2350-riscv': [903, 1040, 1288, 1784, 2280, 2714], 'rp2350-arm': [842, 985, 1265, 1825, 2385, 2875] }, waiting = [0, 8, 16, 32, 48, 62];
  for (const k in disp) { const T = targets[k]; disp[k].forEach((c, i) => assert(T.dispatchBase + T.dispatchPerMessage * waiting[i] >= c, `${k}: dispatch allowance below ${c} cycles at ${waiting[i]} waiting`)); }
  console.log('ok  the scan scheduler\'s dispatch allowance covers every dispatch measured on both RP2350 cores, from an empty to a nearly full queue');
  // the default scheduler (one queue per handler), board suite 4: worst over 0 to 62 waiting messages, 7 handlers
  const q = { 'rp2350-riscv': 733, 'rp2350-arm': 702 };
  for (const k in q) { const p = compile(src, { target: targets[k] }); assert(p.handlers.length === 7 && p.dispatchCycles >= q[k], `${k}: queue dispatch allowance ${p.dispatchCycles} below ${q[k]}`); }
  console.log('ok  the default scheduler\'s dispatch allowance covers the board measurements on both RP2350 cores');
}
{ // with a chip profile, the cost table charges a neuron spike its real price and the C output turns on timing mode
  const T = require('../targets')['rp2350-riscv'], one = src => compile(src, { target: T }).handlers[0].steps;
  const base = 'rt_process A, mailbox: 2, memory: 1.kb do\n  neuron n, leak: 200, threshold: 10, rest: 0.ms\n  on {:go, x}, every: 1.s, deadline: 1.s do\n    BODY\n  end\nend\n';
  const spike = one(base.replace('BODY', 'spike n, x do\n      skip\n    end')), empty = one(base.replace('BODY', 'skip'));
  assert(spike - empty >= 35, 'spike charged ' + (spike - empty));
  assert(/#pragma GCC optimize/.test(toC(compile(base.replace('BODY', 'skip'), { target: T }))));
  console.log('ok  with a chip profile a spike costs ' + (spike - empty) + ' steps and the C output uses timing mode');
}
{ // dual-core profiles cover the worst cases measured on core 1 while core 0 was busy (Fear:loom and Eye:patch)
  const T = require('../targets'), m = { 'rp2350-riscv-dual': [160, 640], 'rp2350-arm-dual': [186, 594] };
  for (const k in m) { const p = compile(src, { target: T[k] }), lo = p.handlers.find(h => h.m === 'loom'), pa = p.handlers.find(h => h.m === 'patch');
    assert(lo.steps * T[k].cyclesPerStep >= m[k][0] && pa.steps * T[k].cyclesPerStep >= m[k][1], k); }
  console.log('ok  dual-core profiles cover the core-1 measurements on both chips');
}
require('./ext');
require('./range');
require('./contract');
require('./extern');
