# Shared between cores: core 0 writes base_in then req; core 1 writes half1 then done.
base_in = 0
req = 0
done = 0
half1 = 0

def core1():
    global done, half1
    last = 0
    while True:
        r = req
        if r != last:
            last = r
            b = base_in
            t = 0
            for k in range(1000, 2000):
                s = b + k
                s = (s * 33 + s // 32 + 7) % 1048573
                s = (s * 33 + s // 32 + 7) % 1048573
                t += s % 1009
            half1 = t
            done = r

seq = 0

def handle(msg, a, now):
    global req, base_in, seq
    if msg == 'block':
        seq += 1
        base_in = a[0]
        req = seq
        b = a[0]
        t = 0
        for k in range(0, 1000):
            s = b + k
            s = (s * 33 + s // 32 + 7) % 1048573
            s = (s * 33 + s // 32 + 7) % 1048573
            t += s % 1009
        while done != seq:
            pass
        act('sum', t + half1)
