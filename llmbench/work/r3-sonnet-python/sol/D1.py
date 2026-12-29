# (k*k mod 1009, weight) precomputed so core 1 does no allocation while running
SQ = [(k * k) % 1009 for k in range(2000)]
WT = [k % 7 + 1 for k in range(2000)]

def checksum(base):
    sq = SQ
    wt = WT
    b = base % 1009
    s = 0
    for k in range(2000):
        v = b + sq[k]
        if v >= 1009:
            v -= 1009
        s += v * wt[k]
    return s

def core1():
    while True:
        v = recv()
        if v is not None:
            act('sum', checksum(v))

def handle(msg, a, now):
    if msg == 'touch':
        act('ack', a[0])
    elif msg == 'block':
        send(a[0])
