last = 0

def handle(msg, a, now):
    global last
    if msg == 'sensors':
        n = (a[2] - a[0]) * 60
        s = abs(n) // 1000
        if a[1] > 700:
            s = s // 2
        if n < 0:
            s = -s
        if s != last:
            last = s
            act('steer', s)
