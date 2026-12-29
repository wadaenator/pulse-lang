st = 0  # 0 idle, 1 want length, 2 data, 3 checksum
L = 0
n = 0
tot = 0

def handle(msg, a, now):
    global st, L, n, tot
    if msg != 'byte':
        return
    b = a[0]
    if b == 255:
        st = 1
        return
    if st == 0:
        return
    if st == 1:
        if b < 1 or b > 16:
            act('bad', 0)
            st = 0
            return
        L = b
        n = 0
        tot = 0
        st = 2
        return
    if st == 2:
        tot += b
        n += 1
        if n >= L:
            st = 3
        return
    if st == 3:
        if b == tot % 255:
            act('packet', tot)
        else:
            act('bad', L)
        st = 0
