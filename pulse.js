#!/usr/bin/env node
/* Pulse on the command line.
     node pulse.js check program.pulse [--chip pico2|pico2-riscv|esp32]
     node pulse.js c     program.pulse [--chip …] [--fast] [-o program.gen.c] */
const fs = require('fs'), { compile, toC, toH, usesExtern } = require('./compiler'), targets = require('./targets');
const CHIP = { pico2: 'rp2350-arm', 'pico2-riscv': 'rp2350-riscv', esp32: 'esp32' };
const a = process.argv.slice(2), opt = (n, d) => { const i = a.indexOf(n); return i < 0 ? d : a[i + 1]; };
const cmd = a[0], file = a[1], chip = opt('--chip', 'pico2'), us = v => v >= 1000 ? +(v / 1000).toFixed(2) + ' ms' : +v.toFixed(1) + ' µs';
const quit = (m, c = 1) => { console.error(m); process.exit(c); };
if (!['check', 'c'].includes(cmd) || !file) quit('Use:  node pulse.js check program.pulse [--chip pico2|pico2-riscv|esp32]\n      node pulse.js c program.pulse [--chip …] [--fast] [-o program.gen.c]', 2);
if (!CHIP[chip]) quit(`Unknown chip "${chip}". Known: ${Object.keys(CHIP).join(', ')}`, 2);
let src; try { src = fs.readFileSync(file, 'utf8'); } catch { quit(`Cannot read ${file}`, 2); }
let p; try { p = compile(src, { target: targets[CHIP[chip]], fast: a.includes('--fast') }); } catch (e) {
  const m = /^Line (\d+): ([\s\S]*)$/.exec(e.message); if (!m) throw e;
  const L = src.split('\n'), n = +m[1], w = String(n + 1).length;
  quit(`${file}, line ${n}: refused\n\n${[n - 1, n, n + 1].filter(k => k > 0 && k <= L.length).map(k => `${k === n ? '>' : ' '} ${String(k).padStart(w)} | ${L[k - 1]}`).join('\n')}\n\n${m[2]}.`);
}
if (cmd === 'c') { const c = toC(p), o = opt('-o'); if (o) { fs.writeFileSync(o, c); const hd = o.replace(/\.c$/, '') + '.h'; if (usesExtern(p)) fs.writeFileSync(hd, toH(p)); console.error('Wrote ' + o + (usesExtern(p) ? ' and ' + hd : '')); } else process.stdout.write(c); process.exit(0); }
console.log(`${file}: accepted for ${targets[CHIP[chip]].name}\n`);
const names = p.handlers.map(h => `${h.proc} :${h.m}`), w = Math.max(...names.map(n => n.length));
p.handlers.forEach((h, i) => console.log(`  ${names[i].padEnd(w)}  at most ${us(h.quickest).padStart(9)} of ${us(h.deadline)}`));
for (const f of p.fns) if (f.proof) console.log(`  the promise of ${f.name} holds (${f.proof === 'ranges' ? 'proven from the value ranges' : 'tried ' + f.proof})`);
console.log(`\n  busy at most ${p.loads.slice(0, p.procs.some(x => x.core) ? 2 : 1).map((l, i) => `${Math.round(l * 100)}%${p.procs.some(x => x.core) ? ' on core ' + i : ''}`).join(', ')}; memory ${p.memory} bytes`);
