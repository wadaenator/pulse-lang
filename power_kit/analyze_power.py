#!/usr/bin/env python3
"""Pulse power analysis: cuts an FNB58 meter log into BUSY, SLEEP and IDLE phases and reports power per phase.

Every power firmware (Pulse and MicroPython) runs the same schedule, over and over:
    marker (3 s spinning, 2 s idle)  then  phase of 60 s,  for BUSY, SLEEP, IDLE in turn.
The script finds the markers in the current trace, so it needs no clock shared with the board.

Usage:  python3 analyze_power.py pulse_riscv.csv micropython_arm.csv ...  [--plot]
Accepted logs: CSV with a header naming time, voltage and current columns (OpenFNB58 export and most
others), or the whitespace output of usb-multimeter / fnirsi_logger (time, sample, volts, amps, ...).
"""
import sys, csv, math, statistics as st

PHASES = ('BUSY', 'SLEEP', 'IDLE')
MARK_HI, MARK_LO, PHASE = 3.0, 2.0, 60.0
SKIP_START, SKIP_END = 5.0, 2.0          # ignore the edges of each phase

def num(x):
    try: return float(x)
    except ValueError: return None

def load(path):
    """Returns (t seconds, volts, amps) lists."""
    with open(path, newline='') as f: text = f.read()
    lines = [l for l in text.splitlines() if l.strip() and not l.lstrip().startswith('#')]
    first = lines[0]
    if ',' in first or ';' in first or '\t' in first:
        dialect = csv.Sniffer().sniff(first, delimiters=',;\t')
        rows = list(csv.reader(lines, dialect))
        head = [h.strip().lower() for h in rows[0]]
        if all(num(h) is None for h in head if h):
            def col(*keys, avoid=()):
                for i, h in enumerate(head):
                    if any(k in h for k in keys) and not any(a in h for a in avoid): return i
                return None
            it = col('time', 'stamp', 'sec'); iv = col('volt', 'vbus', 'u(', 'u [', avoid=('d+', 'd-', 'dp', 'dn'))
            ia = col('curr', 'amp', 'ibus', 'i(', 'i [')
            if iv is None or ia is None: sys.exit(f'{path}: cannot find voltage and current columns in {rows[0]}')
            ma = 'ma' in head[ia]; data = rows[1:]
        else:
            it, iv, ia, ma, data = 0, 1, 2, False, rows
        t, v, a = [], [], []
        for k, r in enumerate(data):
            try:
                tv = num(r[it]) if it is not None else k * 0.01
                vv, av = num(r[iv]), num(r[ia])
            except IndexError: continue
            if tv is None or vv is None or av is None:
                if it is not None and vv is not None and av is not None: tv = k * 0.01   # unparsable clock: assume 100 samples/s
                else: continue
            t.append(tv); v.append(vv); a.append(av / 1000 if ma else av)
    else:   # usb-multimeter / fnirsi_logger: time sample volts amps ...
        t, v, a = [], [], []
        for l in lines:
            p = l.split()
            if len(p) >= 4 and all(num(x) is not None for x in p[:4]):
                t.append(float(p[0])); v.append(float(p[2])); a.append(float(p[3]))
    if len(t) < 100: sys.exit(f'{path}: too few samples ({len(t)})')
    if st.median(a) > 1.0: a = [x / 1000 for x in a]          # looks like mA
    t0 = t[0]; return [x - t0 for x in t], v, a

def resample(t, y, dt=0.1):
    """Averages onto a regular grid of dt seconds."""
    n = int(t[-1] / dt) + 1; s = [0.0] * n; c = [0] * n
    for ti, yi in zip(t, y): k = int(ti / dt); s[k] += yi; c[k] += 1
    out, last = [], y[0]
    for k in range(n):
        if c[k]: last = s[k] / c[k]
        out.append(last)
    return out

def find_markers(a, dt=0.1):
    """Marker = 3 s high then 2 s low. Scores every start time by (mean of first 3 s) - (mean of next 2 s)
    minus the drop from the low part into whatever follows, then picks peaks about 65 s apart."""
    n, H, L = len(a), int(MARK_HI / dt), int(MARK_LO / dt)
    pre = [0.0]
    for x in a: pre.append(pre[-1] + x)
    mean = lambda i, j: (pre[j] - pre[i]) / (j - i)
    score = [mean(i, i + H) - mean(i + H, i + H + L) for i in range(n - H - L)]
    if not score: return []
    # pick well-separated peaks first, then keep those near the typical marker height; this ignores
    # junk at the start of a log (another device, or the board being plugged in), which scores far higher
    order = sorted(range(len(score)), key=lambda i: -score[i])
    peaks = []
    for i in order:
        if score[i] <= 0: break
        if all(abs(i - j) * dt > PHASE * 0.8 for j in peaks): peaks.append(i)
    expected = max(3, int(n * dt / (PHASE + MARK_HI + MARK_LO)))
    typical = st.median(sorted((score[i] for i in peaks), reverse=True)[:expected])
    if typical < 0.0003: return []                     # no marker stands out: the schedule is not running
    on = lambda i: min(a[i:i + H + L]) > 0.0005          # board powered for the whole marker
    picked = [i for i in peaks if 0.5 * typical < score[i] < 2.0 * typical and on(i)]
    return sorted(picked)

def analyse(path):
    t, v, a = load(path)
    dt = 0.1; A = resample(t, a, dt); V = resample(t, v, dt)
    # skip anything before the board's last power-up (a stretch of 5 s or more at zero current)
    start, run = 0, 0
    for k, x in enumerate(A):
        run = run + 1 if x < 0.0005 else 0
        if run * dt >= 5 and k < len(A) // 2: start = k + 1
    while start < len(A) and A[start] < 0.0005: start += 1
    if start: print(f'{path}: ignoring the first {start * dt:.0f} s (before the board was last powered up)')
    marks = [m for m in find_markers(A, dt) if m >= start]
    windows = []
    for m in marks:
        s = int((m * dt + MARK_HI + MARK_LO + SKIP_START) / dt); e = int((m * dt + MARK_HI + MARK_LO + PHASE - SKIP_END) / dt)
        if e <= len(A): windows.append((s, e))
    if len(windows) < 3: sys.exit(f'{path}: found {len(marks)} markers; need at least 3 complete phases (log for 10 minutes; if the trace is flat, the firmware is not running its schedule)')
    means = [st.fmean(A[s:e]) for s, e in windows]
    # the schedule is cyclic BUSY, SLEEP, IDLE; pick the offset that makes BUSY highest and IDLE lowest
    def fit(off):
        lab = lambda j: [means[k] for k in range(len(means)) if (k + off) % 3 == j]
        return st.fmean(lab(0)) - st.fmean(lab(2))
    off = max(range(3), key=fit)
    res = {p: [] for p in PHASES}
    for k, (s, e) in enumerate(windows):
        p = PHASES[(k + off) % 3]
        res[p].append((st.fmean(A[s:e]) * 1000, st.fmean(x * y for x, y in zip(A[s:e], V[s:e])) * 1000))
    out = {'file': path, 'markers': len(marks), 'minutes': t[-1] / 60, 'volts': st.fmean(V)}
    for p in PHASES:
        if res[p]:
            ma = [x[0] for x in res[p]]; mw = [x[1] for x in res[p]]
            out[p] = dict(n=len(ma), mA=st.fmean(ma), mA_sd=st.pstdev(ma) if len(ma) > 1 else 0.0, mW=st.fmean(mw))
    return out, (t, a, marks, windows, off)

def report(results):
    print('\n| Run | Phase | Phases measured | Current (mA) | Spread between phases (mA) | Power (mW) | Energy per minute (J) |')
    print('| --- | --- | --- | --- | --- | --- | --- |')
    for r in results:
        for p in PHASES:
            if p in r: x = r[p]; print(f"| {r['file']} | {p} | {x['n']} | {x['mA']:.2f} | {x['mA_sd']:.2f} | {x['mW']:.1f} | {x['mW'] * 60 / 1000:.3f} |")
    print('\nCost of the brain itself (phase minus IDLE, same run):')
    print('| Run | BUSY minus IDLE (mW) | SLEEP minus IDLE (mW) | SLEEP brain energy per minute (mJ) |')
    print('| --- | --- | --- | --- |')
    for r in results:
        if all(p in r for p in PHASES):
            b, s = r['BUSY']['mW'] - r['IDLE']['mW'], r['SLEEP']['mW'] - r['IDLE']['mW']
            print(f"| {r['file']} | {b:.2f} | {s:.2f} | {s * 60:.0f} |")
    full = [r for r in results if all(p in r for p in PHASES)]
    if len(full) >= 2:
        print('\nRatios of SLEEP brain power (row divided by column); SLEEP is the realistic mode, since a real device sleeps between ticks:')
        base = {r['file']: max(r['SLEEP']['mW'] - r['IDLE']['mW'], 1e-6) for r in full}
        print('| | ' + ' | '.join(base) + ' |'); print('| --- ' * (len(base) + 1) + '|')
        for f, x in base.items(): print(f'| {f} | ' + ' | '.join(f'{x / y:.2f}' for y in base.values()) + ' |')
    print('\nNote: the meter resolves 0.01 mA. Differences smaller than the spread between phases are not meaningful.')

def plot(path, t, a, marks, windows, off):
    try: import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    except ImportError: print('(matplotlib not installed: no plot)'); return
    fig, ax = plt.subplots(figsize=(12, 4)); ax.plot(t, [x * 1000 for x in a], lw=0.4, color='#555')
    for k, (s, e) in enumerate(windows):
        ax.axvspan(s * 0.1, e * 0.1, alpha=0.15, color=('#d62728', '#1f77b4', '#2ca02c')[(k + off) % 3])
        ax.text(s * 0.1, ax.get_ylim()[1], PHASES[(k + off) % 3], fontsize=7, va='top')
    for m in marks: ax.axvline(m * 0.1, color='k', lw=0.5, ls=':')
    ax.set_xlabel('seconds'); ax.set_ylabel('mA'); ax.set_title(path); fig.tight_layout()
    out = path.rsplit('.', 1)[0] + '_phases.png'; fig.savefig(out, dpi=120); print('plot:', out)

if __name__ == '__main__':
    files = [f for f in sys.argv[1:] if not f.startswith('--')]
    if not files: sys.exit(__doc__)
    results = []
    for f in files:
        r, extra = analyse(f); results.append(r)
        print(f"{f}: {r['minutes']:.1f} min, {r['markers']} markers, {r['volts']:.3f} V")
        if '--plot' in sys.argv: plot(f, *extra)
    report(results)
