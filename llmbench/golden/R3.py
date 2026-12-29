base = 0
k = 2000
s = 0
def handle(msg, a, now):
    global base, k, s
    if msg == 'touch':
        act('ack', a[0])
    elif msg == 'block':
        base = a[0]; k = 0; s = 0
    elif k < 2000:
        for j in range(k, k + 50):
            s += ((base + j * j) % 1009) * (j % 7 + 1)
        k += 50
        if k == 2000:
            act('sum', s)
