# E4: core 0 only acks touches and queues samples (with arrival time).
# Core 1 always works on the newest waiting sample (stack of index segments);
# when the newest remaining one can no longer finish in time, all older ones are dropped.
SIZE = 1024
MASK = 1023
ids = [0] * SIZE
vs = [0] * SIZE
ts = [0] * SIZE
head = 0          # written only by core 0

SEGN = 512
seglo = [0] * SEGN
seghi = [0] * SEGN
LIMIT = 20000 - 1500 - 400   # us: deadline minus safety margin minus cost of one G

def handle(msg, a, now):
    global head
    if msg == 'touch':
        act('ack', a[0])
    elif msg == 'sample':
        h = head
        i = h & MASK
        ids[i] = a[0]
        vs[i] = a[1]
        ts[i] = time_us()
        head = h + 1

def core1():
    top = 0       # all indices below top have been seen (pushed as segments)
    sp = 0        # number of segments on the stack
    while True:
        h = head
        if h != top:
            if sp == SEGN:
                sp = 0            # cannot happen in practice; old work would be stale anyway
            seglo[sp] = top
            seghi[sp] = h
            sp += 1
            top = h
        if sp == 0:
            continue
        hi = seghi[sp - 1] - 1
        if hi <= seglo[sp - 1]:
            sp -= 1
        else:
            seghi[sp - 1] = hi
        if hi < h - SIZE + 64:
            sp = 0
            continue
        i = hi & MASK
        if time_us() - ts[i] > LIMIT:
            sp = 0                # this and everything older is too late: drop
            continue
        s = vs[i]
        d = ids[i]
        for j in range(35):
            s = (s * 33 + (s >> 5) + j) % 1048573
        act('out', (s % 1000) * 4096 + d % 4096)
