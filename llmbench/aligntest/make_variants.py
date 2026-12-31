import re, sys
src, out, hdr, arch = sys.argv[1:5]
txt = open(src).read(); names = ['k_div', 'k_shr', 'k_bestc', 'k_bestp']
if arch == 'arm':   # the loop exactly as in the round-4 firmware (Haiku E3 and Opus E3), same encodings
    names.insert(0, 'k_exact')
    txt += '''
k_exact:
\tpush\t{r4, lr}
\tldr\tr4, .L900
\tmov.w\tip, #0
\tmov\tr3, r0
\tb.n\t.L902
.L901:
\tcmp\tr3, #0
\tit\tlt
\taddlt\tr3, #31
\tadd.w\tr2, r2, r3, asr #5
\tadd\tr2, ip
\tsmull\tr3, r1, r4, r2
\tasrs\tr3, r2, #31
\tadd\tr1, r2
\trsb\tr3, r3, r1, asr #19
\trsb\tr1, r3, r3, lsl #18
\tadd.w\tr3, r3, r1, lsl #2
\tadd.w\tip, ip, #1
\tsubs\tr3, r2, r3
.L902:
\tcmp.w\tip, #1000
\tadd.w\tr2, r3, r3, lsl #5
\tbne.n\t.L901
\tmov\tr0, r3
\tpop\t{r4, pc}
\t.align\t2
.L900:
\t.word\t-2147477503
\t.size\tk_exact, .-k_exact
'''
nop = '\tnop.n\n' if arch == 'arm' else '\t.option push\n\t.option rvc\n\tc.nop\n\t.option pop\n'
res = ['\t.syntax unified\n\t.thumb\n' if arch == 'arm' else '']
for n in names:
    m = re.search(r'^%s:\n(.*?)^\t\.size\t%s,.*?$' % (n, n), txt, re.S | re.M); body = m[1]
    body = '\n'.join(l for l in body.split('\n') if not re.match(r'\s*(\.cfi|@|\.loc|\.p2align|\.align)', l) or '.align\t2' in l)
    # literal pools need word alignment; loops must not be padded
    for mem in ('f', 'r'):
        for off in range(8):
            t = f'{n}_{mem}{off}'; b = re.sub(r'\.(L\w+)', lambda q: f'.{q[1]}_{t}', body)
            sect = '.text.align_test' if mem == 'f' else '.time_critical.align_test'
            res.append(f'\t.section {sect},"ax",%progbits\n\t.balign 16\n\t.global {t}\n' + ('\t.thumb_func\n' if arch == 'arm' else '') + f'\t.type {t}, %function\n{t}:\n' + nop * off + b + f'\n\t.size {t}, .-{t}\n\t.balign 16\n')
open(out, 'w').write('\n'.join(res))
h = 'typedef int32_t (*Kern)(int32_t, int32_t);\n' + ''.join(f'int32_t {n}_{m}{o}(int32_t, int32_t);\n' for n in names for m in 'fr' for o in range(8))
h += 'static const Kern KERN[%d][2][8]' % len(names) + ' = {' + ','.join('{' + ','.join('{' + ','.join(f'{n}_{m}{o}' for o in range(8)) + '}' for m in 'fr') + '}' for n in names) + '};\n'
h += '#define NK %d\n' % len(names)
open(hdr, 'w').write(h)
