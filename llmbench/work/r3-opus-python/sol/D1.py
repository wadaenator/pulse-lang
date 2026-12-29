KK = [(k * k) % 1009 for k in range(2000)]
W = [(k % 7) + 1 for k in range(2000)]

def handle(msg, a, now):
    if msg == 'touch':
        act('ack', a[0])
    elif msg == 'block':
        send(a[0])

def core1():
    kk = KK
    w = W
    while True:
        b = recv()
        if b is None:
            continue
        b = b % 1009
        s = 0
        for k in range(2000):
            t = b + kk[k]
            if t >= 1009:
                t -= 1009
            s += t * w[k]
        act('sum', s)
