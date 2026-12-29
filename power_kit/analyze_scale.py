#!/usr/bin/env python3
"""Pulse scale test analysis: cuts an FNB58 meter log into the phases of the scale firmware and fits a line.

The scale firmwares (Pulse: pulse_scale_*.uf2, MicroPython: micropython_scale_arm.uf2) repeat one cycle:
    long marker (6 s spinning, 2 s idle), IDLE (no brain), then for N = 1, 2, 4, 8, 16, 32 cats:
    short marker (3 s spinning, 2 s idle) and a phase with N cats, each phase PHASE seconds long.
The script finds the markers, labels the phases (IDLE is the lowest; the order is fixed), averages each phase
over all cycles in the log, and fits power = IDLE + slope * N for the brain's share.

Usage:  python3 analyze_scale.py pulse_scale_riscv.csv [more logs] [--phase 40] [--plot]
"""
import sys, statistics as st
from analyze_power import load, resample

NS = (0, 1, 2, 4, 8, 16, 32)
MARK_HI, MARK_LO, SKIP_START, SKIP_END = 3.0, 2.0, 5.0, 2.0

def find_markers(a, dt, phase):
    n, H, L = len(a), int(MARK_HI / dt), int(MARK_LO / dt)
    pre = [0.0]
    for x in a: pre.append(pre[-1] + x)
    mean = lambda i, j: (pre[j] - pre[i]) / (j - i)
    score = [mean(i, i + H) - mean(i + H, i + H + L) for i in range(n - H - L)]
    order = sorted(range(len(score)), key=lambda i: -score[i]); peaks = []
    for i in order:
        if score[i] <= 0: break
        if all(abs(i - j) * dt > phase * 0.8 for j in peaks): peaks.append(i)
    if not peaks: return []
    expected = max(3, int(n * dt / (phase + MARK_HI + MARK_LO)))
    typical = st.median(sorted((score[i] for i in peaks), reverse=True)[:expected])
    if typical < 0.0003: return []
    return sorted(i for i in peaks if 0.5 * typical < score[i] < 2.0 * typical and min(a[i:i + H + L]) > 0.0005)

def analyse(path, phase):
    t, v, a = load(path); dt = 0.1; A = resample(t, a, dt); V = resample(t, v, dt)
    start, run = 0, 0
    for k, x in enumerate(A):
        run = run + 1 if x < 0.0005 else 0
        if run * dt >= 5 and k < len(A) // 2: start = k + 1
    marks = [m for m in find_markers(A, dt, phase) if m >= start]
    win = []
    for m in marks:
        s = int((m * dt + MARK_HI + MARK_LO + SKIP_START) / dt); e = int((m * dt + MARK_HI + MARK_LO + phase - SKIP_END) / dt)
        if e <= len(A): win.append((s, e))
    if len(win) < len(NS): sys.exit(f'{path}: found {len(win)} complete phases; need at least one full cycle of {len(NS)} (log for at least {len(NS) * (phase + 6) / 60 * 2:.0f} minutes)')
    mw = [st.fmean(x * y for x, y in zip(A[s:e], V[s:e])) * 1000 for s, e in win]
    ma = [st.fmean(A[s:e]) * 1000 for s, e in win]
    # IDLE is the lowest phase of each cycle; pick the labelling that makes the IDLE-labelled phases lowest
    off = min(range(len(NS)), key=lambda o: st.fmean(mw[k] for k in range(len(win)) if (k + o) % len(NS) == 0))
    res = {}
    for k in range(len(win)):
        res.setdefault(NS[(k + off) % len(NS)], []).append((ma[k], mw[k]))
    return res, (t, a, marks, win, off)

def report(path, res):
    idle = st.fmean(x[1] for x in res[0])
    print(f'\n{path}')
    print('| Cats | Phases | Current (mA) | Power (mW) | Brain (mW, minus IDLE) | Per cat (mW) |')
    print('| --- | --- | --- | --- | --- | --- |')
    pts = []
    for n in NS:
        if n not in res: continue
        c = st.fmean(x[0] for x in res[n]); p = st.fmean(x[1] for x in res[n]); b = p - idle
        if n: pts.append((n, b))
        print(f"| {n if n else 'IDLE'} | {len(res[n])} | {c:.2f} | {p:.1f} | {b:.2f} | {b / n:.3f} |" if n else f"| IDLE | {len(res[n])} | {c:.2f} | {p:.1f} | | |")
    if len(pts) >= 2:
        xs, ys = [p[0] for p in pts], [p[1] for p in pts]; mx, my = st.fmean(xs), st.fmean(ys)
        sxx = sum((x - mx) ** 2 for x in xs); slope = sum((x - mx) * (y - my) for x, y in pts) / sxx; icpt = my - slope * mx
        ss = sum((y - my) ** 2 for y in ys); r2 = 1 - sum((y - (icpt + slope * x)) ** 2 for x, y in pts) / ss if ss else 0
        print(f'\nStraight line through the brain power: {slope:.3f} mW per cat, intercept {icpt:.2f} mW, R² = {r2:.4f}')
        print('A straight line (R² near 1, intercept near 0) means energy grows in proportion to the work.')
        print('Where a firmware cannot keep up (see "cat time handled" on its serial port), the core is busy all the time and the line flattens.')
    print('Note: the meter resolves 0.01 mA (about 0.05 mW at 5 V).')

def plot(path, t, a, marks, win, off):
    try: import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    except ImportError: print('(matplotlib not installed: no plot)'); return
    fig, ax = plt.subplots(figsize=(12, 4)); ax.plot(t, [x * 1000 for x in a], lw=0.4, color='#555')
    for k, (s, e) in enumerate(win):
        n = NS[(k + off) % len(NS)]; ax.axvspan(s * 0.1, e * 0.1, alpha=0.18, color='#2a9d8f' if n == 0 else '#e76f51')
        ax.text(s * 0.1, ax.get_ylim()[1], 'IDLE' if n == 0 else f'{n}', fontsize=7, va='top')
    ax.set_xlabel('seconds'); ax.set_ylabel('mA'); ax.set_title(path)
    out = path.rsplit('.', 1)[0] + '_scale.png'; fig.tight_layout(); fig.savefig(out, dpi=120); print('plot:', out)

if __name__ == '__main__':
    args = sys.argv[1:]; phase = 40.0; do_plot = '--plot' in args
    if '--phase' in args: i = args.index('--phase'); phase = float(args[i + 1]); del args[i:i + 2]
    for p in [x for x in args if not x.startswith('--')]:
        res, extra = analyse(p, phase); report(p, res)
        if do_plot: plot(p, *extra)
