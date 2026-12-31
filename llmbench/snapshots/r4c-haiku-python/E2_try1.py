# Task E2: core 0 timestamps and stores each sample; core 1 computes G and writes
# prefix totals PREF[i]. A query counts samples that arrived >= 2 ms earlier
# (with a 0.2 ms safety margin, counting extra recent samples is allowed),
# waits for PREF[n-1] on core 1, then sends n and total.

MAXN = 12002
V = [-1] * MAXN
PREF = [-1] * MAXN
T = [0] * MAXN
M = 0
cut = 0

def G(v):
    s = v
    for j in range(35):
        s = (s * 33 + s // 32 + j) % 1048573
    return s % 1000

def core1():
    i = 0
    tot = 0
    while True:
        v = V[i]
        while v < 0:
            v = V[i]
        tot += G(v)
        PREF[i] = tot
        i += 1

def handle(msg, a, now):
    global M, cut
    if msg == 'sample':
        T[M] = time_us()
        V[M] = a[0]
        M += 1
    elif msg == 'query':
        lim = time_us() - 1800
        while cut < M and T[cut] <= lim:
            cut += 1
        n = cut
        tot = 0
        if n > 0:
            tot = PREF[n - 1]
            while tot < 0:
                tot = PREF[n - 1]
        act('n', n)
        act('total', tot)
