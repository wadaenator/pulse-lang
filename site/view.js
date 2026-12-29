{
const $ = i => document.getElementById(i), cv = $('view'), g = cv.getContext('2d'), sc = $('strip'), sg = sc.getContext('2d');
let prog = Pulse.compile(BRAIN), world, runs = [], spikes = [], speed = 1, playing = !matchMedia('(prefers-reduced-motion:reduce)').matches, last = 0, carry = 0, flash = 0, toast = null, seen = 0;
const policy = () => document.querySelector('[name=pol]:checked').value;
function start(seed = Math.random() * 1e9 | 0) {
  runs = []; spikes = []; seen = 0; toast = null; carry = 0;
  world = new World(prog, { Runtime: PulseRuntime, policy: policy(), seed, onRun: (p, h, a, b, late) => { runs.push([p, a, b, late]); if (runs.length > 900) runs.splice(0, 300); }, onSpike: () => { spikes.push(world.ms); flash = world.ms; if (spikes.length > 40) spikes.shift(); } });
}
// drawing: one low sun on the left, five layers
const size = (c, x) => { const d = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); } x.setTransform(d, 0, 0, d, 0, 0); return [w, h]; };
const hash = n => { const s = Math.sin(n * 127.1) * 43758.5; return s - Math.floor(s); };
const el = (x, y, a, b, r = 0) => { g.beginPath(); g.ellipse(x, y, a, b, r, 0, 7); g.fill(); };
function scene(W, H, S, cam, gy) {
  let k = g.createLinearGradient(0, 0, 0, gy); k.addColorStop(0, '#e2685f'); k.addColorStop(.55, '#f7a98b'); k.addColorStop(1, '#fcdca6'); g.fillStyle = k; g.fillRect(0, 0, W, H);
  g.fillStyle = '#fff0c4'; el(W * .2, gy - S * 2.2, S * .42, S * .42);
  const hills = (f, col, base, amp, step) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, gy); const o = cam * f; for (let x = 0; x <= W + 8; x += 8) { const u = (x / S + o) / step; g.lineTo(x, gy - S * (base + amp * (Math.sin(u) + .5 * Math.sin(u * 2.3 + 1)))); } g.lineTo(W, gy); g.fill(); };
  hills(.12, '#c98a8f', 1.6, .3, 1.7); hills(.3, '#7f6f86', 1.25, .22, .9);
  // trees
  const o = cam * .55; for (let i = Math.floor(o / 2.4) - 1; i < (o + W / S) / 2.4 + 1; i++) { const x = (i * 2.4 + hash(i) * 1.1 - o) * S, h = 1.7 + hash(i + 9) * .8; g.fillStyle = '#4a3347'; g.fillRect(x - S * .05, gy - h * S, S * .1, h * S); g.fillStyle = '#2f6a5e'; el(x, gy - h * S, S * .62, S * .55); el(x + S * .4, gy - (h - .25) * S, S * .4, S * .36); g.fillStyle = '#5f9a74'; el(x - S * .18, gy - (h + .14) * S, S * .36, S * .28); }
  // fence: the cat's refuge, top at 1.25 m
  const l = cam, p = .34; for (let i = Math.floor(l / p) - 1; i < (l + W / S) / p + 1; i++) { const x = (i * p - l) * S, w = p * S * .92; g.fillStyle = ['#a5543c', '#994b37', '#ad5c41'][((i % 3) + 3) % 3]; g.fillRect(x, gy - 1.25 * S, w, 1.25 * S); g.fillStyle = '#d98a5c'; g.fillRect(x, gy - 1.25 * S, Math.max(1.5, w * .08), 1.25 * S); }
  g.fillStyle = '#6f3230'; g.fillRect(0, gy - .5 * S, W, S * .06); g.fillStyle = '#e39a68'; g.fillRect(0, gy - 1.29 * S, W, S * .07);
  g.fillStyle = '#3f7a4f'; g.fillRect(0, gy - 2, W, H - gy + 2); g.fillStyle = '#7fb060'; g.fillRect(0, gy - 2, W, S * .07); g.fillStyle = '#2e5f45'; g.fillRect(0, gy + S * .35, W, H);
}
function grass(W, S, cam, gy) { for (let i = Math.floor(cam / .16) - 1; i < (cam + W / S) / .16 + 1; i++) { const x = (i * .16 + hash(i) * .1 - cam) * S, h = (.06 + hash(i + 3) * .13) * S; g.fillStyle = hash(i + 7) > .5 ? '#5d9a56' : '#8cbf66'; g.beginPath(); g.moveTo(x - S * .02, gy + S * .1); g.quadraticCurveTo(x, gy - h * .4, x + S * .05, gy + S * .1 - h * 1.5); g.quadraticCurveTo(x + S * .03, gy, x + S * .03, gy + S * .1); g.fill(); } }
function cat(x, y, S, c, t) {
  const air = c.mode === 'jump' || c.mode === 'climb', fast = c.mode === 'dash', walk = c.mode === 'walk', hurt = t - c.hurt < 600; if (hurt && Math.floor(t / 70) % 2) return;
  g.save(); g.translate(x, y); g.scale(S * c.dir, S); if (c.mode === 'climb') g.rotate(-.8); else if (air) g.rotate(Math.max(-.4, Math.min(.4, -c.vy * .09))); g.lineCap = 'round'; g.lineJoin = 'round';
  const ink = '#241229', lit = '#7a4a63', u = t / (fast ? 28 : 75), sw = walk || fast ? Math.sin(u) : 0, st = fast ? .17 : .07, sit = !walk && !air && !fast;
  g.strokeStyle = ink; g.lineWidth = .065; g.beginPath(); // tail
  if (sit) { g.moveTo(-.2, -.05); g.bezierCurveTo(-.42, .0, -.5, -.2, -.4, -.3 - .04 * Math.sin(t / 260)); } else { g.moveTo(-.26, -.27); g.bezierCurveTo(-.42, -.3, -.46, fast || air ? -.26 : -.5, -.6, fast || air ? -.36 : -.56 - .03 * sw); } g.stroke();
  g.fillStyle = ink;
  if (sit) {
    g.beginPath(); g.moveTo(-.26, 0); g.bezierCurveTo(-.34, -.26, -.12, -.36, .05, -.46); g.lineTo(.17, -.42); g.bezierCurveTo(.2, -.24, .2, -.1, .2, 0); g.closePath(); g.fill();
    g.strokeStyle = lit; g.lineWidth = .018; g.beginPath(); g.moveTo(-.25, -.1); g.bezierCurveTo(-.27, -.25, -.12, -.33, .02, -.42); g.stroke(); g.beginPath(); g.moveTo(.09, -.2); g.lineTo(.1, -.02); g.stroke();
  } else {
    g.lineWidth = .075; g.strokeStyle = ink; const L = air ? [[-.22, -.2, -.42, -.04], [-.16, -.2, -.34, -.02], [.18, -.2, .38, -.12], [.13, -.2, .34, -.04]] : [[-.2, -.2, -.2 + sw * st, -.03], [-.15, -.2, -.17 - sw * st, -.03], [.17, -.2, .18 - sw * st, -.03], [.12, -.2, .15 + sw * st, -.03]];
    for (const [a, b, d, e] of L) { g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo((a + d) / 2 + .03, (b + e) / 2, d, e); g.stroke(); }
    el(0, -.25, .3, .115, fast ? .04 : -.04); g.strokeStyle = lit; g.lineWidth = .018; g.beginPath(); g.ellipse(0, -.25, .27, .095, -.04, 3.5, 5.6); g.stroke();
  }
  const hx = sit ? .13 : .33, hy = sit ? -.53 : -.37; g.fillStyle = ink; el(hx, hy, .135, .115); // head
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(hx + s * .12, hy - .02); g.lineTo(hx + s * .105, hy - .2); g.lineTo(hx + s * .015, hy - .1); g.fill(); }
  g.fillStyle = '#b5647a'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(hx + s * .1, hy - .07); g.lineTo(hx + s * .095, hy - .155); g.lineTo(hx + s * .05, hy - .1); g.fill(); }
  const look = Math.max(-.014, Math.min(.014, (c.look - 25) / 25 * .02)) * c.dir, scare = t - flash < 350; g.fillStyle = '#ffd95a'; el(hx - .035, hy - .01, .034, scare ? .042 : .028); el(hx + .06, hy - .01, .032, scare ? .042 : .028);
  g.fillStyle = '#160a1a'; el(hx - .035 + look, hy - .01, scare ? .022 : .01, scare ? .03 : .025); el(hx + .06 + look, hy - .01, scare ? .021 : .01, scare ? .03 : .025);
  g.fillStyle = '#d9798c'; el(hx + .02, hy + .038, .014, .01); g.strokeStyle = '#cbb0bd'; g.lineWidth = .006; for (const s of [-1, 1]) for (const d of [0, .03]) { g.beginPath(); g.moveTo(hx + .02 + s * .04, hy + .045 + d * .4); g.lineTo(hx + .02 + s * .17, hy + .03 + d); g.stroke(); }
  g.restore();
}
function threat(t, X, Y, S, ms) {
  g.save(); g.translate(X(t.x), Y(t.y)); g.scale(S * -t.s, S); g.lineCap = 'round'; g.lineJoin = 'round';
  if (t.kind === 'hawk') { const f = Math.sin(ms / 50) * .15, a = t.lock && !t.up; g.rotate(a ? .7 : 0); g.fillStyle = '#5a2f2a'; g.beginPath(); g.moveTo(-.02, -.02); g.bezierCurveTo(-.2, a ? -.2 : -.4 - f, -.5, a ? -.2 : -.4 - f * 2, -.62, a ? -.12 : -.2 - f * 2); g.bezierCurveTo(-.4, -.08, -.2, .06, .06, .08); g.fill(); g.fillStyle = '#8a4b38'; el(0, .02, .24, .1); g.beginPath(); g.moveTo(-.2, 0); g.lineTo(-.42, -.02); g.lineTo(-.4, .1); g.fill(); g.fillStyle = '#e8c9a4'; el(.05, .06, .13, .055); g.fillStyle = '#8a4b38'; el(.24, -.02, .09, .08); g.fillStyle = '#ffc44d'; g.beginPath(); g.moveTo(.31, -.04); g.quadraticCurveTo(.42, -.02, .37, .06); g.lineTo(.3, .02); g.fill(); g.fillStyle = '#160a1a'; el(.26, -.03, .016, .016); }
  if (t.kind === 'dog') { const u = ms / 32, w = Math.sin(u); g.translate(0, .4); g.strokeStyle = '#6b3a22'; g.lineWidth = .1; for (const [a, k] of [[-.32, 1], [-.24, -1], [.26, -1], [.18, 1]]) { g.beginPath(); g.moveTo(a, -.35); g.lineTo(a + w * k * .22, -.04); g.stroke(); } g.lineWidth = .06; g.beginPath(); g.moveTo(-.4, -.5); g.quadraticCurveTo(-.6, -.6, -.62, -.78 + w * .05); g.stroke(); g.fillStyle = '#c0763f'; el(0, -.44, .44, .17); g.fillStyle = '#f0d3a6'; el(.12, -.36, .24, .08); g.fillStyle = '#c0763f'; el(.46, -.62, .17, .14); g.fillStyle = '#e0a469'; el(.6, -.56, .13, .07); g.fillStyle = '#5b2b20'; el(.36, -.62, .06, .14, .4); el(.71, -.59, .035, .03); g.fillStyle = '#b8323c'; g.beginPath(); g.moveTo(.5, -.51); g.quadraticCurveTo(.6, -.38, .68, -.52); g.fill(); g.fillStyle = '#160a1a'; el(.5, -.66, .02, .02); g.fillStyle = '#b8323c'; g.fillRect(.29, -.6, .05, .2); }
  if (t.kind === 'snake') { const out = Math.abs(t.x - t.base); g.strokeStyle = '#8b1f4b'; g.lineWidth = .08; g.beginPath(); g.moveTo(-out - .3, .1); g.quadraticCurveTo(-out - .12, -.12, -out * .6, .04); g.quadraticCurveTo(-out * .3, .1, 0, 0); g.stroke(); g.strokeStyle = '#f0a35e'; g.lineWidth = .025; g.setLineDash([.03, .07]); g.stroke(); g.setLineDash([]); g.fillStyle = '#a52a55'; el(.05, 0, .09, .055); g.fillStyle = '#ffd95a'; el(.08, -.02, .014, .014); g.strokeStyle = '#d8323c'; g.lineWidth = .012; if (Math.floor(ms / 90) % 3) { g.beginPath(); g.moveTo(.13, .01); g.lineTo(.23, .01); g.stroke(); } }
  if (t.kind === 'pot') { if (t.broken) { g.fillStyle = '#c55a36'; for (let i = 0; i < 6; i++) { g.fillRect((i - 3) * .09, -.02 - .03 * (i % 2), .06, .05); } g.fillStyle = '#4b2b24'; el(0, .04, .18, .04); } else { g.rotate((ms - t.go) / 700); g.fillStyle = '#3f8a56'; for (const a of [-.5, 0, .5]) el(a * .22, -.26, .05, .13, a); g.fillStyle = '#e0486a'; el(0, -.38, .07, .06); g.fillStyle = '#c55a36'; g.beginPath(); g.moveTo(-.15, -.12); g.lineTo(.15, -.12); g.lineTo(.1, .16); g.lineTo(-.1, .16); g.fill(); g.fillStyle = '#e07a4c'; g.fillRect(-.17, -.17, .34, .08); g.fillRect(-.13, -.09, .04, .22); } }
  g.restore();
}
function draw() {
  const [W, H] = size(cv, g), S = H / 4.3, gy = H - S * .55, w = world, c = w.cat, cam = c.x - W / S / 2, X = x => (x - cam) * S, Y = y => gy - y * S;
  scene(W, H, S, cam, gy);
  g.fillStyle = 'rgba(25,45,35,.4)'; el(X(c.x), gy + S * .04, S * .32 * (1 - c.y * .3), S * .045); for (const t of w.threats) if (t.kind !== 'snake') el(X(t.x), gy + S * .04, S * .3 / (1 + t.y * .35), S * .035);
  if (w.mouse) { const m = w.mouse; g.save(); g.translate(X(m.x), gy); g.scale(S * m.dir, S); g.fillStyle = '#e9d6cc'; el(0, -.055, .1, .055); el(.09, -.06, .05, .04); g.fillStyle = '#e79aa5'; el(.06, -.11, .03, .03); g.strokeStyle = '#e79aa5'; g.lineWidth = .014; g.beginPath(); g.moveTo(-.09, -.04); g.quadraticCurveTo(-.2, .0, -.25, -.08); g.stroke(); g.fillStyle = '#160a1a'; el(.11, -.07, .009, .009); g.restore(); }
  for (const t of w.threats) threat(t, X, Y, S, w.ms);
  cat(X(c.x), Y(c.y), S, c, w.ms); grass(W, S, cam, gy + S * .12);
  for (; seen < w.events.length; seen++) { const e = w.events[seen], n = { hawk: 'hawk', snake: 'snake', dog: 'dog', pot: 'flowerpot', mouse: 'mouse' }[e.kind]; toast = { ms: e.ms, bad: e.text === 'hit', s: e.text === 'hit' ? `Hit by the ${n}` : e.text === 'dodged' ? `Dodged the ${n}` : 'Caught a mouse' }; }
  g.textAlign = 'center'; if (w.dead) { g.fillStyle = 'rgba(43,22,49,.82)'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff3e6'; g.font = '700 30px "Baloo 2",sans-serif'; g.fillText('Nine lives gone', W / 2, H / 2 - 12); g.font = '600 17px "Nunito Sans",sans-serif'; g.fillText(`It lasted ${Math.round(w.ms / 1000)} seconds. Tap for a new garden.`, W / 2, H / 2 + 18); }
  else if (toast && w.ms - toast.ms < 900) { g.font = '700 20px "Baloo 2",sans-serif'; const tw = g.measureText(toast.s).width + 28; g.fillStyle = toast.bad ? '#b52a17' : '#2b1631'; g.beginPath(); g.roundRect(W / 2 - tw / 2, 14, tw, 36, 18); g.fill(); g.fillStyle = '#fff3e6'; g.fillText(toast.s, W / 2, 39); }
}
function strip() {
  const [W, H] = size(sc, sg), css = getComputedStyle(document.body), ink = css.color, P = prog.procs, lab = 66, now = world.ms * 1000, span = 250000, rh = (H - 8) / P.length, x = t => lab + (t - now + span) / span * (W - lab), dark = parseInt(ink.match(/\d+/)[0]) > 128;
  sg.clearRect(0, 0, W, H); sg.font = '600 14px "Nunito Sans",sans-serif'; sg.textBaseline = 'middle';
  P.forEach((p, i) => { sg.fillStyle = dark ? '#3a2740' : '#fff3e6'; sg.fillRect(lab, i * rh + 3, W - lab, rh - 6); sg.fillStyle = ink; sg.fillText(p.name.slice(0, 8), 0, i * rh + rh / 2); });
  for (const [p, a, b, late] of runs) { if (b < now - span || a > now) continue; const x0 = Math.max(lab, x(a)); sg.fillStyle = late ? '#d8321c' : P[p].name === 'Eye' ? (dark ? '#8d7296' : '#c99a86') : (dark ? '#7fd0c4' : '#0d5f5b'); sg.fillRect(x0, p * rh + 6, Math.max(1.5, x(b) - x0 - .5), rh - 12); }
  sg.fillStyle = ink; for (const s of spikes) { const q = x(s * 1000); if (q > lab && q <= W) sg.fillRect(q - 1, 0, 2, H - 8); }
}
function hud() { const w = world; $('lives').textContent = w.lives; $('react').textContent = w.lastReact ? w.lastReact.ms.toFixed(0) + ' ms' : '–'; $('dodged').textContent = `${w.dodged} of ${w.met}`; $('energy').textContent = Math.max(0, Math.round(w.energy)) + '%'; }
function frame(t) { const d = Math.min(50, t - last); last = t; if (playing && !world.dead) { carry += d * speed; while (carry >= 1) { world.step(); carry--; } } draw(); strip(); hud(); requestAnimationFrame(frame); }
const label = () => $('play').textContent = playing ? 'Pause' : 'Play';
$('play').onclick = () => { playing = !playing; label(); };
document.querySelectorAll('[name=spd]').forEach(r => r.onchange = () => speed = +r.value);
document.querySelectorAll('[name=pol]').forEach(r => r.onchange = () => start());
$('throw').onclick = e => { const k = e.target.dataset.k; if (k && !world.dead) { world.add(k); if (!playing) { playing = true; label(); } } };
$('again').onclick = () => start(); cv.onclick = () => { if (world.dead) start(); };
// measured with bench.js, 200 gardens per scheduler
const RES = {"deadline":{"runs":200,"dodgedPct":93.7,"met":9979,"survivedAll":198,"medianLifeS":120,"livesLeft":5.84,"reactMs":{"p50":69.7800000000002,"p99":158.0500000000029,"max":1228.4400000000023,"n":9454},"reflexLatePct":0,"dropped":0,"chipBusyPct":75.9,"mice":1645,"cause":{"snake":265,"hawk":173,"pot":42,"dog":151}},"arrival":{"runs":200,"dodgedPct":71.7,"met":5653,"survivedAll":1,"medianLifeS":75.16,"livesLeft":0.01,"reactMs":{"p50":96.83000000000175,"p99":212.52999999999884,"max":416.6100000000006,"n":5367},"reflexLatePct":31.538,"dropped":2364074,"chipBusyPct":74.3,"mice":957,"cause":{"snake":783,"hawk":473,"pot":438,"dog":105}}};
$('res').innerHTML = [['Earliest deadline first', RES.deadline], ['First come, first served', RES.arrival]].map(([n, r]) => { const b = (l, v, w) => `<div class="bar"><div><span>${l}</span><b>${v}</b></div><i style="--w:${w}%"></i></div>`; return `<div><h3>${n}</h3><div class="big">${r.survivedAll}</div>of 200 cats survived${b('Threats dodged', r.dodgedPct + '%', r.dodgedPct)}${b('Typical reaction', Math.round(r.reactMs.p50) + ' ms', r.reactMs.p50 / 2.2)}${b('Slowest 1% of reactions, over', Math.round(r.reactMs.p99) + ' ms', r.reactMs.p99 / 2.2)}${b('Late reflex messages', r.reflexLatePct.toFixed(1) + '%', r.reflexLatePct)}</div>`; }).join('');
function table() { $('tab').replaceChildren(...prog.handlers.map(h => { const tr = document.createElement('tr'); [`${h.proc} :${h.m}`, h.worst / 1000 + ' ms', h.quickest / 1000 + ' ms', h.deadline / 1000 + ' ms'].forEach(s => { const d = document.createElement('td'); d.textContent = s; tr.append(d); }); return tr; })); }
const say = (s, bad) => { $('msg').textContent = s; $('msg').className = bad ? 'bad' : ''; };
function build() { try { prog = Pulse.compile($('src').value); } catch (e) { say(e.message, true); return false; } table(); start(); say(`Compiled. Worst-case load is ${Math.round(prog.load * 100)}% of the chip, using ${prog.memory} bytes.`); return true; }
$('run').onclick = () => { if (build()) cv.scrollIntoView({ block: 'center' }); };
$('reset').onclick = () => { $('src').value = BRAIN; build(); };
$('test').onclick = async () => { if (!build()) return; const p = prog, out = []; $('test').disabled = true; for (const pol of ['deadline', 'arrival']) { let alive = 0, met = 0, dod = 0; for (let s = 1; s <= 10; s++) { const w = new World(p, { Runtime: PulseRuntime, policy: pol, seed: s * 7919 }); while (!w.dead && w.ms < 120000) w.step(); alive += !w.dead; met += w.met; dod += w.dodged; say(`Testing ${pol === 'deadline' ? 'earliest deadline' : 'first to arrive'}, garden ${s} of 10`); await new Promise(r => setTimeout(r)); } out.push(`${pol === 'deadline' ? 'Earliest deadline' : 'First to arrive'}: ${alive} of 10 survived, ${met ? Math.round(100 * dod / met) : 0}% dodged.`); } say(out.join(' ')); $('test').disabled = false; };
const hot = window.claude?.hot; hot?.snapshot(() => ({ src: $('src').value, pol: policy() }));
const boot = d => { $('src').value = d?.src || BRAIN; if (d?.pol === 'arrival') $('pol-a').checked = true; build(); if (!$('msg').classList.contains('bad')) say(''); if (!world) start(); label(); requestAnimationFrame(t => { last = t; frame(t); }); };
hot?.ready ? hot.ready(boot) : boot(hot?.data);
}
