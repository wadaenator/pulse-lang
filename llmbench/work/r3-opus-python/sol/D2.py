JJ = [(j * j) % 101 for j in range(100)]
W = [(j % 5) + 1 for j in range(100)]

def handle(msg, a, now):
    if msg == 'sample':
        send(a[0])

def core1():
    jj = JJ
    w = W
    while True:
        v = recv()
        if v is None:
            continue
        b = v % 101
        s = 0
        for j in range(100):
            t = b + jj[j]
            if t >= 101:
                t -= 101
            s += t * w[j]
        act('out', s)
