buf = [0] * 32
pos = 0
count = 0

def handle(msg, a, now):
    global pos, count
    if msg == 'sample':
        buf[pos] = a[0]
        pos = (pos + 1) & 31
        count += 1
        if count % 16 == 0:
            n = count if count < 32 else 32
            m = -1000000
            j = 0
            while j < n:
                if buf[j] > m:
                    m = buf[j]
                j += 1
            act('max', m)
