// The 12 benchmark tasks: language-neutral spec, input trace generator and reference implementation.
// Times are whole milliseconds. Integer division always truncates toward zero.
const tdiv = (a, b) => Math.trunc(a / b), clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
function rng(seed) { let s = seed >>> 0; return () => { s += 0x6D2B79F5; let t = s; t = Math.imul(t ^ (t >>> 15), 1 | t); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const ri = (r, a, b) => a + Math.floor(r() * (b - a + 1));

const T = [];
T.push({ id: '01', name: 'debounce', title: 'Debounced push button',
  msgs: [{ name: 'button', fields: ['level'], every: 1, response: 2, note: 'level is 0 or 1, one sample every 1 ms' }],
  acts: ['press', 'release'],
  spec: `A noisy push button is sampled every 1 ms. The debounced state starts as released (0).
Keep a count of consecutive samples that differ from the debounced state; a sample equal to the state resets the count to 0.
When the count reaches 20, the debounced state flips to the sample's value and the count resets to 0. On flipping to 1, do the action press with value 1; on flipping to 0, do release with value 0.`,
  trace(r) { const ev = []; let lvl = 0, t = 0; while (t < 12000) { const seg = ri(r, 5, 300); const target = r() < .5 ? 0 : 1; for (let k = 0; k < seg && t < 12000; k++, t++) { const noisy = r() < .12 ? 1 - target : target; ev.push([t, 'button', [noisy]]); } } return ev; },
  ref(ev, act) { let st = 0, n = 0; for (const [t, , [s]] of ev) { if (s !== st) { if (++n >= 20) { st = s; n = 0; act(t, st ? 'press' : 'release', st ? 1 : 0); } } else n = 0; } } });

T.push({ id: '02', name: 'thermostat', title: 'Thermostat with hysteresis',
  msgs: [{ name: 'temp', fields: ['tenths'], every: 100, response: 50, note: 'temperature in tenths of a degree, every 100 ms' }],
  acts: ['heater'],
  spec: `The heater starts off. On each temperature reading: if the heater is off and the reading is below 195, switch it on (action heater, value 1); if it is on and the reading is above 205, switch it off (action heater, value 0). Otherwise do nothing.`,
  trace(r) { const ev = []; let x = 200; for (let t = 0; t < 30000; t += 100) { x += ri(r, -6, 6); x = clamp(x, 170, 230); ev.push([t, 'temp', [x]]); } return ev; },
  ref(ev, act) { let on = 0; for (const [t, , [x]] of ev) { if (!on && x < 195) { on = 1; act(t, 'heater', 1); } else if (on && x > 205) { on = 0; act(t, 'heater', 0); } } } });

T.push({ id: '03', name: 'pid', title: 'Integer PID position controller',
  msgs: [{ name: 'pos', fields: ['p'], every: 10, response: 5, note: 'measured position, every 10 ms' },
         { name: 'target', fields: ['v'], every: 200, response: 5, note: 'new set point, at most once per 200 ms' }],
  acts: ['motor'],
  spec: `The target starts at 0; the error sum and the previous error start at 0. A target message only stores the new target.
On each position p: e = target - p; sum = sum + e, then clamped to the range -8000..8000; d = e - previous error; previous error = e;
u = 3*e + sum/8 + 2*d, where the division truncates toward zero; then u is clamped to -1000..1000. Do the action motor with value u on every position message.`,
  trace(r) { const ev = []; let p = 0, tg = 0; for (let t = 0; t < 10000; t += 10) { if (t % 1000 === 500) { tg = ri(r, -2000, 2000); ev.push([t + 1, 'target', [tg]]); } p += Math.sign(tg - p) * ri(r, 0, 25) + ri(r, -3, 3); ev.push([t, 'pos', [p]]); } return ev.sort((a, b) => a[0] - b[0]); },
  ref(ev, act) { let tg = 0, sum = 0, pe = 0; for (const [t, m, [x]] of ev) { if (m === 'target') { tg = x; continue; } const e = tg - x; sum = clamp(sum + e, -8000, 8000); const d = e - pe; pe = e; act(t, 'motor', clamp(3 * e + tdiv(sum, 8) + 2 * d, -1000, 1000)); } } });

T.push({ id: '04', name: 'watchdog', title: 'Heartbeat watchdog',
  msgs: [{ name: 'beat', fields: ['seq'], every: 10, response: 10, note: 'heartbeat from another unit, at most once per 10 ms, at irregular times' },
         { name: 'tick', fields: ['n'], every: 10, response: 10, note: 'clock tick every 10 ms' }],
  acts: ['alarm'],
  spec: `The time of the last heartbeat starts at 0 and the alarm starts off. On a beat: store the current time as the last heartbeat; if the alarm is on, switch it off (action alarm, value 0).
On a tick: if the alarm is off and the current time minus the last heartbeat is 50 ms or more, switch it on (action alarm, value 1).`,
  trace(r) { const ev = []; for (let t = 0; t < 20000; t += 10) ev.push([t, 'tick', [t / 10]]); let t = 1, s = 0; while (t < 20000) { ev.push([t, 'beat', [s++]]); t += r() < .1 ? ri(r, 6, 20) * 10 : ri(r, 1, 4) * 10; } return ev.sort((a, b) => a[0] - b[0]); },
  ref(ev, act) { let last = 0, on = 0; for (const [t, m] of ev) { if (m === 'beat') { last = t; if (on) { on = 0; act(t, 'alarm', 0); } } else if (!on && t - last >= 50) { on = 1; act(t, 'alarm', 1); } } } });

T.push({ id: '05', name: 'average', title: 'Block average',
  msgs: [{ name: 'sample', fields: ['v'], every: 5, response: 20, note: 'a reading every 5 ms' }],
  acts: ['avg'],
  spec: `Count the samples as they arrive. After every 8th sample (the 8th, 16th, 24th and so on), do the action avg with the sum of the last 8 samples divided by 8, truncated toward zero.`,
  trace(r) { const ev = []; let x = 0; for (let t = 0; t < 10000; t += 5) { x = clamp(x + ri(r, -40, 40), -1000, 1000); ev.push([t, 'sample', [x]]); } return ev; },
  ref(ev, act) { let s = 0, n = 0; for (const [t, , [x]] of ev) { s += x; if (++n % 8 === 0) { act(t, 'avg', tdiv(s, 8)); s = 0; } } } });

T.push({ id: '06', name: 'linefollow', title: 'Line follower steering',
  msgs: [{ name: 'sensors', fields: ['l', 'c', 'r'], every: 5, response: 5, note: 'three light sensors, 0 to 1000 each, every 5 ms' }],
  acts: ['steer'],
  spec: `On each reading: steer = (r - l) * 60 / 1000, truncated toward zero; if c is above 700, steer = steer / 2, truncated toward zero.
Do the action steer with that value only when it differs from the last value sent. Before anything is sent, the last value counts as 0.`,
  trace(r) { const ev = []; let pos = 0; for (let t = 0; t < 10000; t += 5) { pos = clamp(pos + ri(r, -30, 30), -1000, 1000); const l = clamp(500 - pos + ri(r, -50, 50), 0, 1000), rr = clamp(500 + pos + ri(r, -50, 50), 0, 1000), c = clamp(1000 - Math.abs(pos) + ri(r, -50, 50), 0, 1000); ev.push([t, 'sensors', [l, c, rr]]); } return ev; },
  ref(ev, act) { let last = 0; for (const [t, , [l, c, r]] of ev) { let s = tdiv((r - l) * 60, 1000); if (c > 700) s = tdiv(s, 2); if (s !== last) { last = s; act(t, 'steer', s); } } } });

T.push({ id: '07', name: 'crossing', title: 'Pedestrian crossing lights',
  msgs: [{ name: 'tick', fields: ['n'], every: 100, response: 50, note: 'clock tick every 100 ms' },
         { name: 'request', fields: ['k'], every: 1000, response: 50, note: 'a pedestrian presses the button, at most once a second' }],
  acts: ['light'],
  spec: `The traffic light has three phases: green (0), yellow (1) and red (2). It starts green, with no request waiting and a phase tick count of 0.
A request message sets the waiting flag and does nothing else.
On each tick, first add 1 to the phase tick count, then: in green, if a request is waiting and the count is at least 50, go to yellow; in yellow, when the count reaches 20, go to red and clear the waiting flag; in red, when the count reaches 40, go to green.
Entering a phase sets the count to 0 and does the action light with the phase's number.`,
  trace(r) { const ev = []; for (let t = 0; t < 60000; t += 100) ev.push([t, 'tick', [t / 100]]); let t = 1 + ri(r, 0, 3000); while (t < 60000) { if (t % 100 === 0) t += 1; ev.push([t, 'request', [0]]); t += ri(r, 1, 12) * 1000 + 1; } return ev.sort((a, b) => a[0] - b[0]); },
  ref(ev, act) { let ph = 0, n = 0, w = 0; for (const [t, m] of ev) { if (m === 'request') { w = 1; continue; } n++; if (ph === 0 && w && n >= 50) { ph = 1; n = 0; act(t, 'light', 1); } else if (ph === 1 && n >= 20) { ph = 2; n = 0; w = 0; act(t, 'light', 2); } else if (ph === 2 && n >= 40) { ph = 0; n = 0; act(t, 'light', 0); } } } });

T.push({ id: '08', name: 'escape', title: 'Escape reflex',
  msgs: [{ name: 'loom', fields: ['dir', 'rate'], every: 4, response: 5, note: 'direction 0 to 3 of the fastest-growing object and its growth rate, every 4 ms' }],
  acts: ['escape'],
  spec: `Keep a run count and the previous direction (starting at 0 and -1), and a ready time (starting at 0).
On each reading: if the rate is above 60 and the direction equals the previous direction, add 1 to the run; otherwise set the run to 1 if the rate is above 60 and to 0 if not. Then store the direction as the previous direction.
If the run is now 3 or more and the current time is at least the ready time, do the action escape with the direction as value, set the ready time to the current time plus 300 ms, and set the run to 0.`,
  trace(r) { const ev = []; let d = 0; for (let t = 0; t < 12000; t += 4) { if (r() < .08) d = ri(r, 0, 3); const rate = r() < .35 ? ri(r, 61, 200) : ri(r, 0, 60); ev.push([t, 'loom', [d, rate]]); } return ev; },
  ref(ev, act) { let run = 0, pd = -1, ready = 0; for (const [t, , [d, rate]] of ev) { if (rate > 60 && d === pd) run++; else run = rate > 60 ? 1 : 0; pd = d; if (run >= 3 && t >= ready) { act(t, 'escape', d); ready = t + 300; run = 0; } } } });

T.push({ id: '09', name: 'hunt', title: 'Mouse hunt',
  msgs: [{ name: 'energy', fields: ['e'], every: 100, response: 50, note: 'energy level 0 to 100, every 100 ms' },
         { name: 'mouse', fields: ['d'], every: 20, response: 30, note: 'signed distance to the mouse in mm, every 20 ms' }],
  acts: ['walk', 'pounce'],
  spec: `Energy starts at 100 and a busy-until time starts at 0. An energy message stores the level.
On a mouse message, if the energy is below 80 and the current time is at least the busy-until time: let dir be 1 if d is 0 or more and -1 otherwise. If the absolute value of d is below 90, do the action pounce with dir and set busy-until to the current time plus 350 ms; otherwise do the action walk with dir.`,
  trace(r) { const ev = []; let e = 100, d = 400; for (let t = 0; t < 15000; t += 20) { if (t % 100 === 40) { e = clamp(e - ri(r, 0, 4) + (r() < .04 ? 40 : 0), 0, 100); ev.push([t + 1, 'energy', [e]]); } d = clamp(d + ri(r, -30, 25), -600, 600); if (r() < .01) d = ri(r, -600, 600); ev.push([t, 'mouse', [d]]); } return ev.sort((a, b) => a[0] - b[0]); },
  ref(ev, act) { let e = 100, busy = 0; for (const [t, m, [x]] of ev) { if (m === 'energy') { e = x; continue; } if (e < 80 && t >= busy) { const dir = x >= 0 ? 1 : -1; if (Math.abs(x) < 90) { act(t, 'pounce', dir); busy = t + 350; } else act(t, 'walk', dir); } } } });

T.push({ id: '10', name: 'scan', title: 'Visual contrast scan',
  msgs: [{ name: 'patch', fields: ['i', 'light'], every: 4, burst: 50, response: 190, note: 'bursts of 50 patches (i = 0 to 49, one per ms), one burst every 200 ms; light is 0 to 255' }],
  acts: ['look'],
  spec: `Keep a scene of 50 values, all starting at 100, plus best (starting at 0) and where (starting at 25).
On each patch: contrast = the sum over k = 0 to 19 of |light - scene[(i + 3*k + 40) mod 50]| * (20 - k). Then scene[i] = light. If contrast is greater than best, set best = contrast and where = i.
If i is 49, do the action look with where, then set best to 0.`,
  trace(r) { const ev = []; for (let b = 0; b < 50; b++) for (let i = 0; i < 50; i++) ev.push([b * 200 + i, 'patch', [i, clamp(120 + Math.round(60 * Math.sin((i + b) / 5)) + ri(r, -30, 30) + (r() < .03 ? 100 : 0), 0, 255)]]); return ev; },
  ref(ev, act) { const sc = new Array(50).fill(100); let best = 0, wh = 25; for (const [t, , [i, l]] of ev) { let c = 0; for (let k = 0; k < 20; k++) c += Math.abs(l - sc[(i + k * 3 + 40) % 50]) * (20 - k); sc[i] = l; if (c > best) { best = c; wh = i; } if (i === 49) { act(t, 'look', wh); best = 0; } } } });

T.push({ id: '11', name: 'slidingmax', title: 'Sliding-window maximum',
  msgs: [{ name: 'sample', fields: ['v'], every: 2, response: 30, note: 'a reading every 2 ms, -10000 to 10000' }],
  acts: ['max'],
  spec: `Remember the last 32 samples. After every 16th sample (the 16th, 32nd, 48th and so on), do the action max with the largest of the last 32 samples (or of all samples so far, if fewer than 32 have arrived).`,
  trace(r) { const ev = []; let x = 0; for (let t = 0; t < 8000; t += 2) { x = clamp(x + ri(r, -300, 300), -10000, 10000); ev.push([t, 'sample', [x]]); } return ev; },
  ref(ev, act) { const w = []; let n = 0; for (const [t, , [x]] of ev) { w.push(x); if (w.length > 32) w.shift(); if (++n % 16 === 0) act(t, 'max', Math.max(...w)); } } });

T.push({ id: '12', name: 'trigger', title: 'Filtered threshold trigger',
  msgs: [{ name: 'raw', fields: ['v'], every: 1, response: 3, note: 'a raw reading 0 to 1000 every 1 ms' }],
  acts: ['trigger'],
  spec: `Keep a filtered value y (starting at 0) and a hold-until time (starting at 0).
On each reading v: previous = y; y = y + (v - y) / 4, truncated toward zero. If previous is below 500, y is 500 or more, and the current time is at least the hold-until time, do the action trigger with y and set hold-until to the current time plus 100 ms.`,
  trace(r) { const ev = []; let base = 200; for (let t = 0; t < 10000; t++) { if (t % 50 === 0) base = r() < .5 ? ri(r, 100, 450) : ri(r, 520, 900); ev.push([t, 'raw', [clamp(base + ri(r, -150, 150), 0, 1000)]]); } return ev; },
  ref(ev, act) { let y = 0, hold = 0; for (const [t, , [v]] of ev) { const p = y; y = y + tdiv(v - y, 4); if (p < 500 && y >= 500 && t >= hold) { act(t, 'trigger', y); hold = t + 100; } } } });

function trace(task) { return task.trace(rng(task.seed != null ? task.seed : parseInt(task.id) * 7919 + 1)); }
function expected(task) { const out = []; task.ref(trace(task), (t, a, v) => out.push([t, a, v])); return out; }
const ALL = T.concat(require('./tasks2').T2, require('./tasks3').T3, require('./tasks4').T4);
module.exports = { T, ALL, trace, expected, tdiv };
