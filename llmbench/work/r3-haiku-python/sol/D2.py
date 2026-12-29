# Task D2: core 0 forwards each sample to core 1; core 1 filters them in order.

SQ = [j * j for j in range(100)]
W = [(j % 5) + 1 for j in range(100)]


def core1():
    while True:
        v = recv()
        if v is None:
            continue
        f = 0
        for j in range(100):
            f += ((v + SQ[j]) % 101) * W[j]
        act('out', f)


def handle(msg, a, now):
    if msg == 'sample':
        send(a[0])
