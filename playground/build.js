// Writes examples.js from examples/*.pulse. Run it after changing an example: node playground/build.js
const fs = require('fs'), path = require('path'), dir = path.join(__dirname, 'examples');
const INFO = { '1-reflex': ['A reflex beside slow work', 10000], '2-too-late': ['Too late: refused', 10000], '3-overload': ['Overload', 100000], '4-promise': ['A false promise', 10000], '5-motor': ['A motor with a limit', 100000], '6-timer': ['A timer', 3000000] };
const list = fs.readdirSync(dir).filter(f => f.endsWith('.pulse')).sort().map(f => { const n = f.replace('.pulse', ''), [title, win] = INFO[n]; return { id: n.replace(/^\d+-/, ''), title, win, src: fs.readFileSync(path.join(dir, f), 'utf8') }; });
fs.writeFileSync(path.join(__dirname, 'examples.js'), '// Written by build.js from examples/*.pulse\nconst EXAMPLES = ' + JSON.stringify(list, null, 1) + ';\n');
console.log(list.length + ' examples');
