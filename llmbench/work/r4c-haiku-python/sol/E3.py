# Task E3: core 0 only stores samples in V[]; core 1 waits for each slot, computes F
# and emits out itself (act works from either core), in sample order.

MAXN = 12002
V = [-1] * MAXN
M = 0

def F(v):
    s = v
    for j in range(14):
        s = (s * 33 + s // 32 + j) % 1048573
    return s % 100000

def core1():
    i = 0
    while True:
        v = V[i]
        while v < 0:
            v = V[i]
        act('out', F(v))
        i += 1

def handle(msg, a, now):
    global M
    if msg == 'sample':
        V[M] = a[0]
        M += 1
