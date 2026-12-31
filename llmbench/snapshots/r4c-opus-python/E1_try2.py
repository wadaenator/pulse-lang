# E1: split 2000 rounds between core 0 (k = 1000..1999) and core 1 (k = 0..999)
jbase = 0
jseq = 0          # written last by core 0; core 1 polls it
h0 = 0            # core 0 half for done0
done0 = 0
r1 = 0            # core 1 half for done1
done1 = 0
seq = 0

def part(base, lo, hi):
    # m(y,7) = (y*33 + (y>>5) + 7) mod P; within a run of 32 y's with equal y>>5
    # the inner argument t = y*33 + c steps by 33, so iterate t directly.
    s = 0
    P = 1048573
    y = base + lo
    e = base + hi
    while y < e:
        q = y >> 5
        ce = (q + 1) << 5
        if ce > e:
            ce = e
        c = q + 7
        for t in range(y * 33 + c, ce * 33 + c, 33):
            x = t % P
            s += ((x * 33 + (x >> 5) + 7) % P) % 1009
        y = ce
    return s

def handle(msg, a, now):
    global jbase, jseq, h0, done0, seq
    if msg == 'block':
        seq += 1
        q = seq
        jbase = a[0]
        jseq = q
        h = part(a[0], 1000, 2000)
        lock.acquire()
        if done1 == q:
            act('sum', h + r1)
        else:
            h0 = h
            done0 = q
        lock.release()

def core1():
    global r1, done1
    last = 0
    while True:
        q = jseq
        if q != last:
            last = q
            r = part(jbase, 0, 1000)
            lock.acquire()
            if done0 == q:
                act('sum', h0 + r)
            else:
                r1 = r
                done1 = q
            lock.release()
