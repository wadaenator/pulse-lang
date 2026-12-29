// Writes one task description per task, shared by all languages.
const fs = require('fs'), { ALL: T } = require('./tasks');
fs.mkdirSync(__dirname + '/../tasks', { recursive: true });
for (const t of T) {
  const msgs = t.msgs.map(m => `| \`${m.name}\` | ${m.fields.map(f => '`' + f + '`').join(', ')} | ${m.note}${m.burst ? '' : ''} | ${m.response} ms |`).join('\n');
  fs.writeFileSync(`${__dirname}/../tasks/${t.id}_${t.name}.md`, `# Task ${t.id}: ${t.title}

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
console.log(fs.readdirSync(__dirname + '/../tasks').join(' '));
