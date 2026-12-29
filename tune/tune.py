# Worst-case autotuner: builds the cat brain and the statement benchmarks with many GCC flag sets, times them in the emulator.
import subprocess, re, json, random, sys, os
BASE = ['-O0','-O1','-O2','-O3','-Os','-Og','-O2 -funroll-loops','-O3 -funroll-all-loops','-O2 -fno-inline','-O2 -fno-tree-loop-optimize',
        '-O2 -fno-tree-vectorize','-O2 -fno-tree-loop-optimize -fno-tree-ch -fno-unroll-loops -fno-tree-dce -fno-tree-dse',
        '-O1 -fno-tree-loop-optimize','-Os -fno-tree-loop-optimize']
TOGGLES = ['-funroll-loops','-fno-inline','-fno-tree-loop-optimize','-fno-tree-ch','-fno-ivopts','-fno-tree-loop-im','-fno-if-conversion',
           '-fno-tree-dce','-fno-schedule-insns2','-falign-loops=8','-fno-tree-pre','-fno-gcse','-fpeel-loops','-fno-tree-vrp','-fno-tree-sink']
random.seed(5)
def rnd(): return random.choice(['-O1','-O2','-O3','-Os']) + ' ' + ' '.join(t for t in TOGGLES if random.random() < 0.3)
cfgs = BASE + [rnd() for _ in range(int(sys.argv[1]) if len(sys.argv) > 1 else 20)]
def run(prog, flags):
    b = f'/tmp/bt-{prog}'
    subprocess.run(['cmake', '-S', '.', '-B', b, f'-DPULSE_FLAGS={flags}'], capture_output=True, check=True)
    r = subprocess.run(['make', '-C', b, '-j2', 'pulse_tune'], capture_output=True, text=True)
    if r.returncode: return None
    nm = subprocess.run([os.environ.get('RISCV_NM', 'riscv-none-elf-nm'), '-S', b + '/pulse_tune.elf'], capture_output=True, text=True).stdout
    size = sum(int(m.group(1), 16) for m in re.finditer(r'^\S+ (\S+) [tT] (?:h\d+|put)\b', nm, re.M))
    out = subprocess.run(['node', 'emu.js', b + '/pulse_tune.uf2', '60'], capture_output=True, text=True).stdout
    hs = {m[0]: dict(lo=int(m[1]), slo=int(m[2]), hi=int(m[3]), shi=int(m[4]), bound=int(m[5])) for m in re.findall(r'CALIB (\S+) min (\d+) steps (\d+) max (\d+) steps (\d+) bound (\d+)', out)}
    return dict(size=size, h=hs)
res = []
for f in cfgs:
    r = dict(flags=f, cat=run('cat', f), calib=run('calib', f)); res.append(r)
    c = r['cat']; print(f, '|', c and c['size'], c and max(v['hi'] for v in c['h'].values()), flush=True)
json.dump(res, open('results.json', 'w'), indent=1)
