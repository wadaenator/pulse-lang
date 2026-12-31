// Value ranges: random programs must act the same in C (which uses the proven ranges to drop divides) and in
// JavaScript (which does not), for inputs inside and outside the declared ranges.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), assert = require('assert'), os = require('os');
const dir = path.join(__dirname, '..'), { compile, toC } = require('../compiler'), { Runtime } = require('../runtime');
let x = +(process.env.SEED || 20261231); const u = () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return x >>> 0; }, ri = n => u() % n, pick = a => a[ri(a.length)];
const CONST = [1, 2, 3, 5, 7, 10, 16, 32, 33, 100, 127, 255, 256, 1000, 1009, 4096, 65535, 65536, 100000, 1048573, 1048576, 16777213, 2147483647];
function program() {
  const lit = () => pick([ri(10), ri(1000), pick(CONST)]);
  function ex(v, fns, d) { const k = ri(12);
    if (d <= 0 || k < 2) return ri(4) ? pick(v) : String(lit());
    const a = ex(v, fns, d - 1);
    if (k < 6) return `(${a} ${pick(['%', '%', '/'])} ${pick(CONST)})`;
    if (k < 9) return `(${a} ${pick(['+', '-', '*', '&', '|', '^', '%', '/'])} ${ex(v, fns, d - 1)})`;
    if (k === 9) return `(${a} ${pick(['<<', '>>'])} ${ri(9)})`;
    if (k === 10) return pick([`abs(${a})`, `min(${a}, ${ex(v, fns, d - 1)})`, `max(${a}, ${ex(v, fns, d - 1)})`, `(0 - ${a})`]);
    return fns.length ? `${pick(fns)}(${a}, ${ex(v, fns, d - 1)})` : a; }
  function body(v, fns, state, n, d, pad) { let o = ''; v = [...v];
    for (let i = 0; i < n; i++) { const k = ri(8);
      if (k < 4) { const t = `t${ri(4)}`; o += `${pad}${t} = ${ex(v, fns, 3)}\n`; if (!v.includes(t)) v.push(t); }
      else if (k < 5 && state.length) o += `${pad}${pick(state)} = ${ex(v, fns, 3)}\n`;
      else if (k < 6 && d > 0) { o += `${pad}if ${ex(v, fns, 1)} ${pick(['<', '>', '<=', '>=', '==', '!='])} ${ex(v, fns, 1)}${ri(3) ? '' : ` ${pick(['and', 'or'])} ${pick(v)} ${pick(['<', '>'])} ${lit()}`} do\n${body(v, fns, state, 2, d - 1, pad + '  ')}${ri(2) ? `${pad}else\n${body(v, fns, state, 2, d - 1, pad + '  ')}` : ''}${pad}end\n`; }
      else if (d > 0) { const i2 = `i${d}`; o += `${pad}repeat ${pick([1, 3, 7, 8, 10, 20])} as ${i2} do\n${body([...v, i2], fns, state, 2, d - 1, pad + '  ')}${pad}end\n`; }
      else o += `${pad}skip\n`; }
    return o || `${pad}skip\n`; }
  const rg = () => { const c = ri(4); if (!c) return ''; const lo = ri(3) ? 0 : -ri(5000); return `: ${lo}..${lo + 1 + (ri(3) ? ri(1100000) : ri(300))}`; };
  const fns = []; let s = 'output :r, to: log\noutput :q, to: log\n';
  for (let i = 0; i < 2; i++) { s += `fn f${i}(a, b) do\n  t0 = a\n${body(['a', 'b', 't0'], [...fns], [], 2, 1, '  ')}  return ${ex(['a', 'b', 't0'], [...fns], 2)}\nend\n`; fns.push('f' + i); }
  const r1 = rg(), init = r1 ? +r1.slice(2).split('..')[0] : ri(100);
  s += `rt_process A, mailbox: 8, memory: 2.kb do\n  state g${r1} = ${init}\n  state h = 0\n  on {:in, a${rg()}, b${rg()}}, every: 1.s, deadline: 900.s do\n    t0 = a\n${body(['a', 'b', 'g', 'h', 't0'], fns, ['g', 'h'], 4, 2, '    ')}    act :r, t0\n    act :r, g\n    send B, {:job, ${ex(['a', 'b', 'g', 't0'], fns, 2)}, h}\n  end\nend\n`;
  s += `rt_process B, mailbox: 8, memory: 2.kb do\n  on {:job, c${rg()}, d}, deadline: 900.s do\n    t0 = c\n${body(['c', 'd', 't0'], fns, [], 3, 2, '    ')}    act :q, ${ex(['c', 'd', 't0'], fns, 3)}\n  end\nend\n`;
  return s; }
const N = +(process.env.N || 60), tmp = fs.mkdtempSync(os.tmpdir() + '/pulse-range-'); let quick = 0, plain = 0, acts = 0, made = 0;
const mainC = fs.readFileSync(dir + '/main.c', 'utf8');
while (made < N) {
  const src = program(); let prog; try { prog = compile(src, { usPerStep: 0.001, fast: made % 2 === 1 }); } catch (e) { if (/could need|can take|could send/.test(e.message)) continue; console.log(src); throw e; }
  made++; const c = toC(prog); quick += (c.match(/p_q(div|mod)\(/g) || []).length; plain += (c.match(/p_(div|mod)\(/g) || []).length;
  fs.writeFileSync(tmp + '/brain.gen.c', c); fs.writeFileSync(tmp + '/m.c', mainC);
  execFileSync('gcc', ['-std=gnu11', '-O2', '-w', '-I', tmp, '-I', dir, '-fsanitize=address,undefined', '-fno-sanitize-recover=undefined', '-o', tmp + '/m', tmp + '/m.c']);
  const got = [], rt = new Runtime(prog, { onAct: (a, v) => got.push(`${a} ${v}`) }), inp = [], id = prog.handlers.find(h => h.m === 'in').id;
  for (let i = 0, t = 0; i < 150; i++, t += 1000000) { const val = () => pick([ri(100), ri(1048573), pick(CONST), -ri(6000), u() | 0, 2147483647, -2147483648]), a = val(), b = val(); inp.push(`${t} ${id} ${a} ${b} 0 0`); rt.post(id, [a, b], t); }
  rt.advance(150e6 + 1e7); const out = execFileSync(tmp + '/m', { input: inp.join('\n'), maxBuffer: 1e9 }).toString().trim().split('\n'); out.pop(); out.forEach((l, i) => out[i] = l.split(' ').slice(1).join(' '));
  try { assert.deepStrictEqual(out, got); } catch (e) { const i = out.findIndex((l, k) => l !== got[k]); fs.writeFileSync('/tmp/range_fail.pulse', src); console.log(`program ${made} differs at act ${i}: C "${out[i]}", JavaScript "${got[i]}"; source in /tmp/range_fail.pulse`); process.exit(1); }
  acts += got.length;
}
console.log(`ok  ${N} random programs gave the same ${acts} actions in C and JavaScript; ${quick} divides replaced, ${plain} kept`);
const P = b => `output :r, to: log\nrt_process A, mailbox: 2, memory: 1.kb do\n${b}\nend\n`;
{ const p = compile(P('  state left: 0..40 = 3\n  on {:go, v: 0..1023}, every: 1.s, deadline: 900.ms do\n    left = v\n    act :r, left\n    act :r, v\n  end')), got = [], rt = new Runtime(p, { onAct: (a, v) => got.push(v) });
  [5, -7, 99999].forEach((v, i) => rt.post(0, [v], i * 1e6)); rt.advance(1e7); assert.deepStrictEqual(got, [5, 5, 0, 0, 40, 1023]);
  const bad = [['  on {:go, v: 9..3}, every: 1.s, deadline: 900.ms do\n    act :r, v\n  end', /is empty/], ['  state s: 0..5 = 9\n  on {:go}, every: 1.s, deadline: 900.ms do\n    act :r, s\n  end', /outside its range/]];
  for (const [b, re] of bad) assert.throws(() => compile(P(b)), e => re.test(e.message)); }
{ const p = compile(P('  on {:go, v: 0..1048572}, every: 1.s, deadline: 900.ms do\n    s = v\n    repeat 100 as j do\n      s = (s * 33 + s / 32 + j) % 1048573\n    end\n    act :r, s % 1000\n  end')); assert(!/p_(div|mod)\(/.test(toC(p)), 'the plain formula compiles without a divide'); }
console.log('ok  declared ranges are kept for values from outside, and the plain mixing formula compiles without a divide');
fs.rmSync(tmp, { recursive: true });
