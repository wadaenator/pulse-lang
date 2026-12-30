// Writes one task description per task, shared by all languages.
const fs = require('fs'), { ALL: T } = require('./tasks');
fs.mkdirSync(__dirname + '/../tasks', { recursive: true });
function write(t, dir, file) {
  const msgs = t.msgs.map(m => `| \`${m.name}\` | ${m.fields.map(f => '`' + f + '`').join(', ')} | ${m.note}${m.burst ? '' : ''} | ${m.response} ms |`).join('\n');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(`${dir}/${file}`, `# Task ${t.id}: ${t.title}

## Messages

| Message | Fields | Arrives | Response limit |
| --- | --- | --- | --- |
${msgs}

## Actions

${t.acts.map(a => '`' + a + '`').join(', ')}

## Behaviour

${t.spec}
`);
}
for (const t of T) if (!t.forLang) write(t, __dirname + '/../tasks', `${t.id}_${t.name}.md`);
// round 4: the work is sized per language, so each language gets its own task text
for (const t of T) if (t.forLang) for (const l of ['pulse', 'c', 'python']) write(t.forLang(l), `${__dirname}/../tasks/r4-${l}`, `${t.id}_${t.name}.md`);
console.log(fs.readdirSync(__dirname + '/../tasks').join(' '));
