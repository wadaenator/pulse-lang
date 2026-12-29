const { RP2350 } = require(process.env.RP2350JS || 'rp2040js');
console.log = (...a) => process.stdout.write(a.join(' ') + '\n'); const log = console.log;
console.warn = console.info = console.debug = () => {}; 
const mcu = new RP2350({ loadFirmware: process.argv[2] }); let s = '';
mcu.uart[0].onByte = v => { s += String.fromCharCode(v); };
const t = Date.now(), lim = +(process.argv[3] || 300) * 1000;
try { while (Date.now() - t < lim) { for (let i = 0; i < 100000; i++) mcu.step(); if (s.includes('CALIB done')) break; } } catch (e) { log('ERR', e); }
log(s.split('\n').filter(l => l.startsWith('CALIB')).join('\n') || 'NO OUTPUT: ' + JSON.stringify(s.slice(-300)));
log('secs', (Date.now() - t) / 1000);
