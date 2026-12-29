buf = [-10001] * 32
pos = 0
count = 0

def handle(msg, a, now):
    global pos, count
    if msg == 'sample':
        buf[pos] = a[0]
        pos = (pos + 1) & 31
        count = (count + 1) & 15
        if count == 0:
            act('max', max(buf))
