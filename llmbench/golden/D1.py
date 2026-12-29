def handle(msg, a, now):
    if msg == 'touch':
        act('ack', a[0])
    else:
        send(a[0])

def core1():
    while True:
        b = recv()
        if b is None:
            continue
        s = 0
        for k in range(2000):
            s += ((b + k * k) % 1009) * (k % 7 + 1)
        act('sum', s)
