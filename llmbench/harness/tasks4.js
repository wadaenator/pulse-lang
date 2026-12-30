// Round 4: two cores and no ready-made inbox. Each language gets work sized so one core is not enough
// (from the board timings of round 3: C about 0.14 µs, Pulse 0.25 µs, MicroPython 7 µs per loop round).
function rng(seed) { let s = seed >>> 0; return () => { s += 0x6D2B79F5; let t = s; t = Math.imul(t ^ (t >>> 15), 1 | t); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const ri = (r, a, b) => a + Math.floor(r() * (b - a + 1));
// xorshift32, the same on the computer, in C and in MicroPython: the storm trace is generated on the board
function xs(seed) { let x = seed >>> 0; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x; }; }
// mix() has no shortcut: no period, no closed form, and inputs too many to tabulate on the chip.
const mixr = (s, j) => (s * 33 + Math.trunc(s / 32) + j) % 1048573;
const SIZE = { // loop rounds per language
  E1: { c: 100000, pulse: 60000, python: 2000 },
  E2: { c: 1800, pulse: 1000, python: 35 },
  E3: { c: 700, pulse: 400, python: 14 },
  E4: { c: 1800, pulse: 1000, python: 35 } };
const sumE1 = (base, K) => { let S = 0; for (let k = 0; k < K; k++) S += mixr(mixr(base + k, 7), 7) % 1009; return S; };
const G = (v, W) => { let s = v; for (let j = 0; j < W; j++) s = mixr(s, j); return s % 1000; };
const F3 = (v, W) => { let s = v; for (let j = 0; j < W; j++) s = mixr(s, j); return s % 100000; };
const STORM = [[1000, 400], [3000, 400], [5000, 400], [7000, 400], [10000, 400], [15000, 400]]; // samples per second, ms
function stormTrace() { // [t_ms, msg, args]; sample ids count from 0
  const x = xs(2463534242), ev = []; let t = 5000, id = 0, nextTouch = 5000 + (x() % 3000); // µs
  for (const [rate, ms] of STORM) { const end = t + ms * 1000, step = Math.round(1e6 / rate);
    for (; t < end; t += step) { while (nextTouch <= t) { ev.push([nextTouch / 1000, 'touch', [x() % 1000]]); nextTouch += 4000 + (x() % 3000); } ev.push([t / 1000, 'sample', [id++, x() % 1048573]]); } }
  return ev; }
const T4 = [];
T4.push({ id: 'E1', name: 'splitsum', title: 'One sum, split over both cores', mc: true, r4: true, check: 'exact',
  msgs: [{ name: 'block', fields: ['base'], every: 25, response: 25, note: 'a new block every 25 ms; base is 0 to 100000' }], acts: ['sum'],
  forLang(lang) { const K = SIZE.E1[lang]; return { ...this, K,
    spec: `With m(s, j) = (s*33 + s div 32 + j) mod 1048573, where div is integer division rounding down (all values here are positive): for every block, do the action sum with S = the sum over k = 0 to ${K - 1} of (m(m(base + k, 7), 7) mod 1009), within 25 ms of the block's arrival. Sums come in the order of their blocks.
In ${lang === 'c' ? 'C' : lang === 'pulse' ? 'Pulse' : 'MicroPython'} on this chip, all ${K} rounds take about 28 ms on one core, longer than the limit. Split the sum between core 0 and core 1, so each core does about half at the same time, and combine the two halves. S, and every value of m along the way, fits in a 32-bit integer.`,
    trace(r) { const ev = []; for (let b = 0; b < 80; b++) ev.push([b * 25 + 5, 'block', [ri(r, 0, 100000)]]); return ev; },
    ref(ev, act) { for (const [t, , [b]] of ev) act(t, 'sum', sumE1(b, K)); } }; } });
T4.push({ id: 'E2', name: 'snapshot', title: 'Running totals on core 1, consistent answers on core 0', mc: true, r4: true,
  msgs: [{ name: 'sample', fields: ['v'], every: 0.5, response: 2, note: 'a reading 0 to 1048572, every 0.5 ms' },
         { name: 'query', fields: [], every: 3, response: 0.1, note: 'a request for the totals, at irregular times 3 to 7 ms apart' }], acts: ['n', 'total'],
  forLang(lang) { const W = SIZE.E2[lang]; return { ...this, W,
    spec: `With m(s, j) = (s*33 + s div 32 + j) mod 1048573, where div is integer division rounding down (all values here are positive), let G(v) be: start with s = v, then for j = 0 to ${W - 1} set s = m(s, j); G is s mod 1000.
Keep two running totals over all samples so far: N, the number of samples, and TOTAL, the sum of G(v) over all samples.
G takes about 0.25 ms per sample on one core, so with a sample every 0.5 ms core 0 cannot compute it and still answer queries in time: compute G on core 1.
Answer every query within 0.1 ms (100 µs) with two actions, first n with N and then total with TOTAL. The two must belong together: TOTAL must be the sum of G over exactly the first N samples. Every sample that arrived at least 2 ms before the query must be counted. TOTAL, and every value of m along the way, fits in a 32-bit integer.`,
    trace(r) { const ev = []; for (let i = 0; i < 6000; i++) ev.push([+(3 + i * 0.5).toFixed(1), 'sample', [ri(r, 0, 1048572)]]); let t = 10; while (t < 3000) { ev.push([t + 0.25, 'query', []]); t += ri(r, 3, 7); } return ev.sort((a, b) => a[0] - b[0]); },
    ref(ev, act) { /* answers depend on timing; checked by verify */ },
    verify(got, ev, slack) { // pairs n,total; total must equal the prefix sum for n; n must cover samples 2 ms old
      const s = ev.filter(e => e[1] === 'sample'), pre = [0]; for (const e of s) pre.push(pre[pre.length - 1] + G(e[2][0], W));
      const q = ev.filter(e => e[1] === 'query'); if (got.length !== 2 * q.length) return `expected ${2 * q.length} actions (n and total for each of ${q.length} queries), got ${got.length}`;
      for (let i = 0; i < q.length; i++) { const [tn, an, n] = got[2 * i], [tt, at, tot] = got[2 * i + 1], tq = q[i][0];
        if (an !== 'n' || at !== 'total') return `query ${i + 1} at ${tq} ms: expected the actions n then total, got ${an} then ${at}`;
        if (!(n >= 0 && n < pre.length)) return `query ${i + 1} at ${tq} ms: n = ${n} is not a possible count`;
        if (pre[n] !== tot) return `query ${i + 1} at ${tq} ms: n = ${n} but total = ${tot}; the total of the first ${n} samples is ${pre[n]}, so the two do not belong together`;
        const need = s.filter(e => e[0] <= tq - 2 - slack).length, max = s.filter(e => e[0] <= tq).length;
        if (n < need) return `query ${i + 1} at ${tq} ms: n = ${n}, but ${need} samples arrived at least 2 ms earlier`;
        if (n > max) return `query ${i + 1} at ${tq} ms: n = ${n}, more than the ${max} samples that had arrived`;
        if (tt - tq > 0.1 + slack || tn - tq > 0.1 + slack) return `query ${i + 1} at ${tq} ms: answered at ${tt.toFixed(2)} ms, limit ${(tq + 0.1).toFixed(2)} ms${slack ? ` (+${slack} ms on the computer)` : ''}`; }
      return null; } }; } });
T4.push({ id: 'E3', name: 'ownqueue', title: 'Your own queue between the cores', mc: true, r4: true, check: 'exact',
  msgs: [{ name: 'sample', fields: ['v'], every: 0.625, burst: 32, response: 15, note: 'a reading 0 to 1048572; samples come in bursts of 32, 0.05 ms apart, one burst every 20 ms' }], acts: ['out'],
  forLang(lang) { const W = SIZE.E3[lang]; return { ...this, W,
    spec: `With m(s, j) = (s*33 + s div 32 + j) mod 1048573, where div is integer division rounding down (all values here are positive), let F(v) be: start with s = v, then for j = 0 to ${W - 1} set s = m(s, j); F is s mod 100000.
For every sample, do the action out with F(v), within 15 ms of the sample's arrival.
The outputs must come in the order of the samples; none may be lost or repeated. One F takes about 0.1 ms, so a burst of 32 takes about 3 ms; core 0 only receives the samples, and the filtering must run on core 1. Samples arrive 0.05 ms apart within a burst, so core 0's handler must be short.`,
    trace(r) { const ev = []; for (let b = 0; b < 120; b++) for (let i = 0; i < 32; i++) ev.push([+(b * 20 + 5 + i * 0.05).toFixed(2), 'sample', [ri(r, 0, 1048572)]]); return ev; },
    ref(ev, act) { for (const [t, , [v]] of ev) act(t, 'out', F3(v, W)); } }; } });
T4.push({ id: 'E4', name: 'storm', title: 'Overload: more work than both cores can do', mc: true, r4: true,
  msgs: [{ name: 'sample', fields: ['id', 'v'], every: 0.125, response: 20, note: 'id counts 0, 1, 2, ...; v is 0 to 1048572. The rate rises in six steps of 0.4 s: 1000, 3000, 5000, 7000, 10000 and 15000 samples per second' },
         { name: 'touch', fields: ['x'], every: 4, response: 0.1, note: 'a touch, at irregular times 4 to 7 ms apart, throughout' }], acts: ['ack', 'out'],
  forLang(lang) { const W = SIZE.E4[lang]; return { ...this, W,
    spec: `Every touch: do ack with x within 0.1 ms (100 µs). This matters most.
With m(s, j) = (s*33 + s div 32 + j) mod 1048573, where div is integer division rounding down (all values here are positive), let G(v) be: start with s = v, then for j = 0 to ${W - 1} set s = m(s, j); G is s mod 1000.
Every sample: compute G = G(v), and do out with the value G * 4096 + (id mod 4096), within 20 ms of the sample's arrival.
One G takes about 0.25 ms, so one core manages roughly 4000 samples per second; core 0 must also answer touches within 0.1 ms, which leaves it little room for G. The later steps send far more than that: the program cannot keep up, and must not try to. The rules under overload:
- An out more than 20 ms after its sample counts as a failure. A sample you cannot finish in time must be dropped instead; dropping is allowed and not counted as a failure.
- Prefer the newest samples: when you must drop, drop the oldest waiting ones.
- Outs may come in any order, but never twice for the same sample.
- Within these rules, do as many on-time outs as you can; the touch limit still holds the whole time.
The test checks every rule above; how many samples were handled in time is reported, not judged.`,
    trace() { return stormTrace(); },
    ref() { },
    verify(got, ev, slack) {
      const s = new Map(); for (const e of ev) if (e[1] === 'sample') s.set(e[2][0], e);
      const touches = ev.filter(e => e[1] === 'touch'), acks = got.filter(g => g[1] === 'ack'), outs = got.filter(g => g[1] === 'out');
      if (acks.length !== touches.length) return `expected ${touches.length} acks, got ${acks.length}`;
      for (let i = 0; i < touches.length; i++) { if (acks[i][2] !== touches[i][2][0]) return `ack number ${i + 1}: expected ${touches[i][2][0]}, got ${acks[i][2]}`;
        if (acks[i][0] - touches[i][0] > 0.1 + slack) return `ack number ${i + 1}: touch at ${touches[i][0]} ms, ack at ${acks[i][0].toFixed(3)} ms, limit 0.1 ms${slack ? ` (+${slack} ms on the computer)` : ''}`; }
      const seen = new Set(); let onTime = 0;
      const byLow = new Map(); for (const [id] of s) { const k = id % 4096; if (!byLow.has(k)) byLow.set(k, []); byLow.get(k).push(id); }
      for (const [t, , v] of outs) { const low = v & 4095, g = (v - low) / 4096;
        const cand = (byLow.get(low) || []).filter(id => { const e = s.get(id); return e[0] <= t && G(e[2][1], W) === g && !seen.has(id); });
        if (!cand.length) return `an out at ${t.toFixed(2)} ms (value ${v}) matches no sample: wrong G, unknown id, or a repeat`;
        const id = cand.reduce((a, b) => s.get(b)[0] > s.get(a)[0] ? b : a); // the latest that fits
        if (t - s.get(id)[0] > 20 + slack) return `sample ${id} (arrived ${s.get(id)[0]} ms) was answered at ${t.toFixed(2)} ms, more than 20 ms later${slack ? ` (+${slack} ms on the computer)` : ''}; drop such samples instead`;
        seen.add(id); onTime++; }
      this.lastReport = `${onTime} of ${s.size} samples answered in time, ${s.size - onTime} dropped`;
      return null; } }; } });
for (const t of T4) t.seed = t.id.charCodeAt(1) * 7919 + 17;
module.exports = { T4, SIZE, sumE1, G, F3, STORM, stormTrace, xs, mixr };
