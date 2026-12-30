job = [0]      # sequence number, written by core 0
jbase = [0]
done = [0]     # sequence number, written by core 1
res = [0]
seq = 0

def part(lo, hi):
    t = 0
    for i in range(lo, hi):
        s = (i * 33 + (i >> 5) + 7) % 1048573
        s = (s * 33 + (s >> 5) + 7) % 1048573
        t += s % 1009
    return t

def handle(msg, a, now):
    global seq
    b = a[0]
    seq += 1
    jbase[0] = b
    job[0] = seq          # publish after the data
    r = part(b, b + 1000)
    while done[0] != seq:
        pass
    act('sum', r + res[0])

def core1():
    last = 0
    while True:
        s = job[0]
        if s != last:
            b = jbase[0]
            res[0] = part(b + 1000, b + 2000)
            done[0] = s
            last = s
