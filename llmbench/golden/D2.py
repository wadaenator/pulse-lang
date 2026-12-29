def handle(msg, a, now):
    send(a[0])

def core1():
    while True:
        v = recv()
        if v is None:
            continue
        s = 0
        for j in range(100):
            s += ((v + j * j) % 101) * (j % 5 + 1)
        act('out', s)
