// Round 2: five harder tasks. The behaviour is given as requirements, with edge cases the solver must think about.
const tdiv = (a, b) => Math.trunc(a / b), clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
function rng(seed) { let s = seed >>> 0; return () => { s += 0x6D2B79F5; let t = s; t = Math.imul(t ^ (t >>> 15), 1 | t); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const ri = (r, a, b) => a + Math.floor(r() * (b - a + 1));
const T2 = [];

T2.push({ id: 'R1', name: 'alarm', title: 'Pressure alarm that ignores glitches', check: 'props',
  msgs: [{ name: 'pressure', fields: ['p'], every: 1, response: 10, note: 'pressure 0 to 1000, one reading every 1 ms; the sensor sometimes glitches for one or two readings' }],
  acts: ['alarm'],
  spec: `The alarm starts off. Your program must meet all of these requirements; how it does so is up to you.
1. Whenever 5 consecutive readings are above 800 while the alarm is off, switch it on (action alarm, value 1) no later than 10 ms after the 5th of those readings.
2. Only switch it on when the last 3 readings received were all above 800.
3. Whenever 20 consecutive readings are below 700 while the alarm is on, switch it off (action alarm, value 0) no later than 10 ms after the 20th of those readings.
4. Only switch it off when the last 3 readings received were all below 700.
5. The actions must alternate, starting with alarm 1: never send the same value twice in a row.`,
  trace(r) { const ev = []; let t = 0; while (t < 15000) { const kind = r(); const len = ri(r, 30, 400); for (let k = 0; k < len && t < 15000; k++, t++) { let p = kind < .35 ? ri(r, 810, 990) : kind < .7 ? ri(r, 100, 690) : ri(r, 600, 900); if (r() < .03) p = r() < .5 ? ri(r, 820, 1000) : ri(r, 0, 650); ev.push([t, 'pressure', [p]]); } } return ev; },
  ref(ev, act) { let on = 0, hi = 0, lo = 0; for (const [t, , [p]] of ev) { hi = p > 800 ? hi + 1 : 0; lo = p < 700 ? lo + 1 : 0; if (!on && hi >= 5) { on = 1; act(t, 'alarm', 1); } else if (on && lo >= 20) { on = 0; act(t, 'alarm', 0); } } },
  props(ev, got) {
    for (let i = 0; i < got.length; i++) { const [t, a, v] = got[i]; if (a !== 'alarm' || v !== (i % 2 === 0 ? 1 : 0)) return `action ${i + 1} at ${t} ms is alarm ${v}, but the actions must alternate starting with alarm 1`;
      const last = ev.filter(e => e[0] <= t).slice(-3).map(e => e[2][0]); if (last.length < 3 || !last.every(p => v ? p > 800 : p < 700)) return `alarm ${v} at ${t} ms: the last 3 readings were ${last.join(', ')}, which does not allow it (requirement ${v ? 2 : 4})`; }
    let hi = 0, lo = 0;
    const state = t => { let s = 0; for (const g of got) if (g[0] <= t) s = g[2]; return s; };
    for (const [t, , [p]] of ev) { hi = p > 800 ? hi + 1 : 0; lo = p < 700 ? lo + 1 : 0;
      if (hi >= 5 && state(t) === 0 && !got.some(g => g[2] === 1 && g[0] > t && g[0] <= t + 10)) return `5 readings above 800 ended at ${t} ms with the alarm off, but no alarm 1 came by ${t + 10} ms (requirement 1)`;
      if (lo >= 20 && state(t) === 1 && !got.some(g => g[2] === 0 && g[0] > t && g[0] <= t + 10)) return `20 readings below 700 ended at ${t} ms with the alarm on, but no alarm 0 came by ${t + 10} ms (requirement 3)`; }
    return ''; } });

T2.push({ id: 'R2', name: 'median', title: 'Median filter',
  msgs: [{ name: 'sample', fields: ['v'], every: 1, response: 10, note: 'a reading -1000 to 1000 every 1 ms' }],
  acts: ['median'],
  spec: `After every 10th sample (the 10th, 20th, 30th and so on), do the action median with the median of the last 9 samples, that is, the 5th smallest of them (counting repeated values separately).`,
  trace(r) { const ev = []; let x = 0; for (let t = 0; t < 10000; t++) { x = clamp(x + ri(r, -20, 20), -900, 900); const v = r() < .1 ? ri(r, -1000, 1000) : r() < .05 ? x : x + ri(r, -5, 5); ev.push([t, 'sample', [clamp(v, -1000, 1000)]]); } return ev; },
  ref(ev, act) { const w = []; let n = 0; for (const [t, , [v]] of ev) { w.push(v); if (w.length > 9) w.shift(); if (++n % 10 === 0) act(t, 'median', [...w].sort((a, b) => a - b)[4]); } } });

T2.push({ id: 'R3', name: 'busy', title: 'Heavy checksum beside a fast reflex', check: 'perAction',
  msgs: [{ name: 'touch', fields: ['x'], every: 5, response: 1, note: 'a touch sensor event, at most every 5 ms, at irregular times' },
         { name: 'block', fields: ['base'], every: 100, response: 100, note: 'a new data block every 100 ms' },
         { name: 'tick', fields: ['n'], every: 2, response: 1, note: 'a clock tick every 2 ms that needs no action; you may use it to spread work' }],
  acts: ['ack', 'sum'],
  spec: `Every touch must be answered with the action ack and the touch's x, within 1 ms.
Every block must be answered within 100 ms with the action sum and S = the sum over k = 0 to 1999 of ((base + k*k) mod 1009) * (k mod 7 + 1). Blocks are answered in the order they came; a block's sum is never needed after the next block arrives.
Each message must finish quickly enough that no touch waits longer than 1 ms. The chip runs C at about 20 loop rounds per microsecond, Pulse at about 10, and MicroPython at about 0.2 (one loop round every 5 µs).`,
  trace(r) { const ev = []; for (let t = 0; t < 10200; t += 2) ev.push([t, 'tick', [t / 2]]); for (let b = 0; b < 100; b++) ev.push([b * 100 + 51, 'block', [ri(r, 0, 100000)]]); let t = 3; while (t < 10000) { if (t % 100 === 51) t += 2; ev.push([t, 'touch', [ri(r, 0, 999)]]); t += ri(r, 3, 20) * 2; } return ev.sort((a, b) => a[0] - b[0]); },
  ref(ev, act) { for (const [t, m, [x]] of ev) { if (m === 'touch') act(t, 'ack', x); else if (m === 'block') { let s = 0; for (let k = 0; k < 2000; k++) s += ((x + k * k) % 1009) * (k % 7 + 1); act(t, 'sum', s); } } } });

T2.push({ id: 'R4', name: 'packets', title: 'Serial packet parser',
  msgs: [{ name: 'byte', fields: ['b'], every: 1, response: 5, note: 'one received byte, 0 to 255, every 1 ms' }],
  acts: ['packet', 'bad'],
  spec: `Bytes arrive from a noisy serial line. A packet is: the start byte 255, a length byte L, L data bytes, and a checksum byte equal to the sum of the data bytes mod 255. Data, length and checksum bytes are never 255.
- Bytes before the first start byte, or between packets, are ignored.
- A valid length is 1 to 16. If the length byte is 0 or above 16, do the action bad with value 0 and ignore bytes until the next start byte.
- When the checksum byte arrives: if it is right, do the action packet with the sum of the data bytes (not mod 255); if it is wrong, do the action bad with value L.
- A start byte always begins a new packet, even in the middle of one; the unfinished packet is dropped without any action.
Each action must come within 5 ms of the byte that completes it.`,
  trace(r) { const ev = []; let t = 0; const put = b => ev.push([t++, 'byte', [b]]);
    while (t < 12000) { const n = ri(r, 0, 4); for (let i = 0; i < n; i++) put(ri(r, 0, 254)); const L = r() < .08 ? (r() < .5 ? 0 : ri(r, 17, 254)) : ri(r, 1, 16); put(255); put(L); if (L < 1 || L > 16) continue;
      const d = []; for (let i = 0; i < L; i++) d.push(ri(r, 0, 254)); const cut = r() < .1 ? ri(r, 0, L - 1) : -1; for (let i = 0; i < L; i++) { if (i === cut) break; put(d[i]); } if (cut >= 0) continue;
      let c = d.reduce((a, b) => a + b, 0) % 255; if (r() < .12) c = (c + ri(r, 1, 253)) % 255; put(c); } return ev; },
  ref(ev, act) { let st = 0, L = 0, n = 0, s = 0; for (const [t, , [b]] of ev) { if (b === 255) { st = 1; continue; }
      if (st === 1) { if (b < 1 || b > 16) { act(t, 'bad', 0); st = 0; } else { L = b; n = 0; s = 0; st = 2; } }
      else if (st === 2) { s += b; if (++n === L) st = 3; }
      else if (st === 3) { if (s % 255 === b) act(t, 'packet', s); else act(t, 'bad', L); st = 0; } } } });

T2.push({ id: 'R5', name: 'timers', title: 'Eight software timers',
  msgs: [{ name: 'start', fields: ['id', 'ms'], every: 3, response: 3, note: 'start timer id (0 to 7) for ms milliseconds (1 to 500), at most every 3 ms' },
         { name: 'cancel', fields: ['id'], every: 3, response: 3, note: 'stop timer id (0 to 7), at most every 3 ms' },
         { name: 'tick', fields: ['n'], every: 2, response: 3, note: 'a clock tick every 2 ms' }],
  acts: ['expired'],
  spec: `There are 8 timers, numbered 0 to 7, all stopped at first.
- start sets timer id to expire at the current time plus ms. If that timer is already running, the new time replaces the old one.
- cancel stops timer id if it is running; otherwise it does nothing. Neither message causes an action.
- On each tick, every running timer whose expiry time is at or before the current time expires: do the action expired with its number and stop it. When several expire on the same tick, report them in increasing number order.
A timer only expires on a tick.`,
  trace(r) { const ev = []; for (let t = 0; t < 20000; t += 2) ev.push([t, 'tick', [t / 2]]); let t = 1; while (t < 20000) { ev.push([t, r() < .75 ? 'start' : 'cancel', [ri(r, 0, 7)]]); const e = ev[ev.length - 1]; if (e[1] === 'start') e[2].push(r() < .2 ? ri(r, 1, 6) : ri(r, 1, 500)); t += 2 * ri(r, 2, 15); } return ev.sort((a, b) => a[0] - b[0]); },
  ref(ev, act) { const exp = new Array(8).fill(-1); for (const [t, m, a] of ev) { if (m === 'start') exp[a[0]] = t + a[1]; else if (m === 'cancel') exp[a[0]] = -1; else for (let i = 0; i < 8; i++) if (exp[i] >= 0 && exp[i] <= t) { act(t, 'expired', i); exp[i] = -1; } } } });

for (const t of T2) t.seed = t.id.charCodeAt(1) * 7919 + 5;
module.exports = { T2 };
