const c=require('./compiler'),p=c.compile(require('fs').readFileSync(__dirname+'/brain.pulse','utf8'));
console.log('worst-case chip load',(p.load*100).toFixed(1)+'%, memory',p.memory,'bytes');for(const h of p.handlers)console.log(`${h.proc} :${h.m}`.padEnd(18),'worst',h.worst/1000,'ms  worst+longest wait',h.quickest/1000,'ms  deadline',h.deadline/1000,'ms');
