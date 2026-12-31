// Contracts: requires and ensures on a fn, and a range on an output. Everything is settled at compile time.
const assert = require('assert'), { compile, toC } = require('../compiler'), { Runtime } = require('../runtime');
const O = 'output :duty: 0..255, to: pin(4)\n', A = b => `rt_process A, mailbox: 2, memory: 1.kb do\n  on {:go, v: 0..1048572, k: 0..999}, every: 1.s, deadline: 900.ms do\n    ${b}\n  end\nend\n`;
const mix = hi => O + `fn m(s, j) do\n  requires s >= 0 and s < 1048573 and j >= 0 and j < 1000\n  ensures result >= 0 and result < ${hi}\n  return (s * 33 + s / 32 + j) % 1048573\nend\n`, c = s => compile(s, { usPerStep: 0.01 });
assert.strictEqual(c(mix(1048573) + A('act :duty, m(v, k) % 256')).fns[0].proof, 'ranges');
assert.strictEqual(c(O + 'fn half(a) do\n  requires a >= 0 and a <= 5000\n  ensures result * 2 <= a and result * 2 + 1 >= a\n  return a / 2\nend\n' + A('act :duty, half(k) / 2')).fns[0].proof, 'all 5001 cases');
c(O + A('act :duty, min(255, v / 1000)')); c(O + A('if k < 256 do\n      act :duty, k\n    end'));
{ const strip = s => s.replace(/^\s*(requires|ensures).*\n/gm, ''), s = mix(1048573) + A('act :duty, m(v, k) % 256'); assert.strictEqual(toC(c(s)), toC(c(strip(s))), 'contracts add no code'); }
c('output :r, to: log\n' + 'rt_process A, mailbox: 2, memory: 1.kb do\n  on {:go}, every: 1.s, deadline: 900.ms do\n    requires = 3\n    ensures = requires + 1\n    act :r, ensures\n  end\nend\n');   // still ordinary names elsewhere
const bad = [
  [mix(1000000) + A('act :duty, m(v, k) % 256'), /does not ensure .* for s = \d+, j = \d+ the result is \d+/],
  [mix(1048573) + A('act :duty, m(v + 1, k) % 256'), /cannot prove that m gets what it requires.*s can be 1\.\.1048573/],
  [O + A('act :duty, v / 1000'), /cannot prove that :duty stays in 0\.\.255: v \/ 1000 can be 0\.\.1048/],
  [O + 'fn avg(a, b) do\n  ensures result >= min(a, b)\n  return (a + b) / 2\nend\n' + A('act :duty, 0'), /does not ensure/],
  [O + 'fn f(a) do\n  requires b > 0\n  return a\nend\n' + A('act :duty, f(k) % 256'), /uses "b"/],
  [O + 'fn f(a) do\n  requires result > 0\n  return a\nend\n' + A('act :duty, f(k) % 256'), /only known in ensures/],
  [O + 'fn f(a, b) do\n  requires a >= 0 and a < 100000 and b >= 0 and b < 100000\n  ensures result + b == a\n  return a - b\nend\n' + A('act :duty, 0'), /No counterexample was found/]];
for (const [s, re] of bad) assert.throws(() => c(s), e => re.test(e.message) || (console.log('->', e.message), false));
console.log(`ok  contracts: proven ones are accepted and add no code, ${bad.length} false or unproven ones are refused`);
// Random contracts: whatever the compiler accepts must hold for every value tried.
let x = +(process.env.SEED || 4711); const u = () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return x >>> 0; }, ri = n => u() % n, pick = a => a[ri(a.length)];
let yes = 0, no = 0, tried = 0, byAll = 0;
const ex = (v, d) => { const k = ri(9); if (d <= 0 || k < 2) return ri(3) ? pick(v) : String(pick([ri(9), ri(300), 32, 1009, 65536])); const a = ex(v, d - 1), b = ex(v, d - 1); return k < 4 ? `(${a} ${pick(['%', '/'])} ${pick([2, 3, 7, 16, 100, 1009])})` : k < 7 ? `(${a} ${pick(['+', '-', '*', '&', '|', '^'])} ${b})` : k === 7 ? `(${a} >> ${ri(6)})` : pick([`min(${a}, ${b})`, `max(${a}, ${b})`, `abs(${a})`]); };
for (let n = 0; n < (+process.env.N || 3000); n++) {
  const lo = -ri(3) * ri(500), hi = lo + ri(pick([20, 400, 100000])), w = ri(60), body = `  t = ${ex(['a', 'b'], 2)}\n  if ${ex(['a', 'b', 't'], 1)} ${pick(['<', '>=', '=='])} ${ex(['a', 'b', 't'], 1)} do\n    t = ${ex(['a', 'b', 't'], 2)}\n  end\n  repeat 3 as i do\n    a = ${ex(['a', 't', 'i'], 2)}\n  end\n`, ret = ex(['a', 'b', 't'], 2);
  const ens = pick([`result >= ${-ri(2000)} and result <= ${ri(200000)}`, `result <= max(a, ${ri(5000)})`, `result < ${1 + ri(3000)} or b > ${ri(40)}`, `result != ${-1 - ri(50)}`, `not (result < ${-ri(9000)})`]);
  const src = `output :r, to: log\nfn f(a, b) do\n  requires a >= ${lo} and a <= ${hi} and b >= 0 and b <= ${w}\n  ensures ${ens}\n${body}  return ${ret}\nend\nrt_process A, mailbox: 2, memory: 1.kb do\n  on {:go, p: ${lo}..${hi}, q: 0..${w}}, every: 1.s, deadline: 900.ms do\n    act :r, f(p, q)\n  end\nend\n`;
  let p; try { p = c(src); } catch (e) { if (!/ensure/.test(e.message)) { console.log(src); throw e; } no++; continue; }
  yes++; if (/^all/.test(p.fns[0].proof)) byAll++;
  const js = new Function('a', 'b', 'result', 'min', 'max', `return ${ens.replace(/\band\b/g, '&&').replace(/\bor\b/g, '||').replace(/\bnot\b/g, '!')}`);
  for (let k = 0; k < 200; k++) { const a = k === 0 ? lo : k === 1 ? hi : lo + ri(hi - lo + 1), b = k < 2 ? k * w : ri(w + 1); let got; const rt = new Runtime(p, { onAct: (_, v) => { got = v; } }); rt.post(0, [a, b], 0); rt.advance(9e5); tried++; if (!js(a, b, got, Math.min, Math.max)) { console.log(src, a, b, got); throw new Error('an accepted contract does not hold'); } }
}
console.log(`ok  ${yes} random contracts were accepted (${byAll} by trying every case) and held in all ${tried} runs; ${no} were refused`);
