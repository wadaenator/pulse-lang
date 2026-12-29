// Round 3: two cores. Every message arrives on core 0; the heavy work only fits if core 1 does it.
function rng(seed) { let s = seed >>> 0; return () => { s += 0x6D2B79F5; let t = s; t = Math.imul(t ^ (t >>> 15), 1 | t); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const ri = (r, a, b) => a + Math.floor(r() * (b - a + 1));
const T3 = [];
const blockSum = base => { let s = 0; for (let k = 0; k < 2000; k++) s += ((base + k * k) % 1009) * (k % 7 + 1); return s; };
const filt = v => { let s = 0; for (let j = 0; j < 100; j++) s += ((v + j * j) % 101) * (j % 5 + 1); return s; };

T3.push({ id: 'D1', name: 'twocore', title: 'Fast reflex on core 0, checksum on core 1', check: 'perAction', mc: true,
  msgs: [{ name: 'touch', fields: ['x'], every: 2, response: 0.1, note: 'a touch event, at irregular times at least 2 ms apart' },
         { name: 'block', fields: ['base'], every: 100, response: 100, note: 'a new data block every 100 ms; base is 0 to 100000' }],
  acts: ['ack', 'sum'], actFrom: { ack: 'touch', sum: 'block' },
  spec: `Every touch must be answered with the action ack and the touch's x within 0.1 ms (100 µs) of its arrival.
Every block must be answered within 100 ms with the action sum and S = the sum over k = 0 to 1999 of ((base + k*k) mod 1009) * (k mod 7 + 1). Sums come in the order of their blocks.
There are no clock ticks. One block's checksum takes far longer than 100 µs on one core in every language (C about 0.3 ms, Pulse about 0.5 ms, MicroPython about 15 ms), so the checksum must run on core 1 while core 0 stays free for touches.`,
  trace(r) { const ev = []; for (let b = 0; b < 30; b++) ev.push([b * 100 + 37, 'block', [ri(r, 0, 100000)]]); let t = 3; while (t < 3000) { ev.push([t, 'touch', [ri(r, 0, 999)]]); t += ri(r, 2, 9); } return ev.sort((a, b) => a[0] - b[0]); },
  ref(ev, act) { for (const [t, m, [x]] of ev) act(t, m === 'touch' ? 'ack' : 'sum', m === 'touch' ? x : blockSum(x)); } });

T3.push({ id: 'D2', name: 'pipeline', title: 'Bursts of samples through a filter on core 1, in order',
  msgs: [{ name: 'sample', fields: ['v'], every: 2, burst: 8, response: 20, note: 'a reading 0 to 1000; samples come in bursts of 8, 0.1 ms apart, one burst every 16 ms' }],
  acts: ['out'], mc: true,
  spec: `For every sample, do the action out with F = the sum over j = 0 to 99 of ((v + j*j) mod 101) * (j mod 5 + 1), within 20 ms of the sample's arrival.
The outputs must come in the same order as the samples, and none may be lost or repeated.
The message handler on core 0 must stay short: in MicroPython one F takes about 0.7 ms, so a burst of 8 takes about 6 ms, longer than core 0 can be kept busy. Do the filtering on core 1.`,
  trace(r) { const ev = []; for (let b = 0; b < 190; b++) for (let i = 0; i < 8; i++) ev.push([+(b * 16 + 5 + i * 0.1).toFixed(1), 'sample', [ri(r, 0, 1000)]]); return ev; },
  ref(ev, act) { for (const [t, , [v]] of ev) act(t, 'out', filt(v)); } });

for (const t of T3) t.seed = t.id.charCodeAt(1) * 7919 + 11;
module.exports = { T3, blockSum, filt };
