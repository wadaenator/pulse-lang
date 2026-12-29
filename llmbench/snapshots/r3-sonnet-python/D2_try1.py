SQ = [(j * j) % 101 for j in range(100)]
WT = [j % 5 + 1 for j in range(100)]

def filt(v):
    sq = SQ
    wt = WT
    b = v % 101
    s = 0
    for j in range(100):
        x = b + sq[j]
        if x >= 101:
            x -= 101
        s += x * wt[j]
    return s

def core1():
    while True:
        v = recv()
        if v is not None:
            act('out', filt(v))

def handle(msg, a, now):
    if msg == 'sample':
        send(a[0])
