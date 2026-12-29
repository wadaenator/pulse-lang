lastv = 0

def tdiv(x, y):
    q = abs(x) // abs(y)
    if (x < 0) != (y < 0):
        q = -q
    return q

def handle(msg, a, now):
    global lastv
    if msg == 'sensors':
        st = tdiv((a[2] - a[0]) * 60, 1000)
        if a[1] > 700:
            st = tdiv(st, 2)
        if st != lastv:
            lastv = st
            act('steer', st)
