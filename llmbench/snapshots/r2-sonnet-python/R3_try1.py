base = 0
k = 2000
total = 0

def handle(msg, a, now):
    global base, k, total
    if msg == 'touch':
        act('ack', a[0])
    elif msg == 'block':
        base = a[0]
        k = 0
        total = 0
    elif k < 2000:
        i = k
        end = i + 60
        if end > 2000:
            end = 2000
        t = total
        b = base
        while i < end:
            t += ((b + i * i) % 1009) * (i % 7 + 1)
            i += 1
        k = i
        total = t
        if i == 2000:
            act('sum', t)
