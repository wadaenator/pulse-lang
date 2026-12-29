# Task D1: touches answered on core 0 at once; block checksums computed on core 1.

SQ = [k * k for k in range(2000)]
W = [(k % 7) + 1 for k in range(2000)]


def core1():
    while True:
        base = recv()
        if base is None:
            continue
        s = 0
        for k in range(2000):
            s += ((base + SQ[k]) % 1009) * W[k]
        act('sum', s)


def handle(msg, a, now):
    if msg == 'touch':
        act('ack', a[0])
    elif msg == 'block':
        send(a[0])
