active = 0
base = 0
k = 0
s = 0
CHUNK = 80

def handle(msg, a, now):
    global active, base, k, s
    if msg == 'touch':
        act('ack', a[0])
    elif msg == 'block':
        base = a[0]
        k = 0
        s = 0
        active = 1
    elif msg == 'tick':
        if active:
            end = k + CHUNK
            if end > 2000:
                end = 2000
            b = base
            acc = s
            i = k
            while i < end:
                x = b + i * i
                if x >= 0:
                    r = x % 1009
                else:
                    r = -((-x) % 1009)
                acc += r * (i % 7 + 1)
                i += 1
            k = i
            s = acc
            if k >= 2000:
                active = 0
                act('sum', s)
