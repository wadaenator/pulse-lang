SZ = 256
buf = [0] * SZ
w = 0            # samples written by core 0 (published after the slot is filled)
snap = (0, 0)    # (N, TOTAL), replaced whole by core 1

def handle(msg, a, now):
    global w
    if msg == 'sample':
        buf[w & 255] = a[0]
        w = w + 1
    elif msg == 'query':
        s = snap
        act('n', s[0])
        act('total', s[1])

def core1():
    global snap
    P = 1048573
    r = 0
    tot = 0
    b = buf
    while True:
        if r != w:
            s = b[r & 255]
            j = 0
            while j < 35:
                s = (s * 33 + (s >> 5) + j) % P
                j += 1
            tot += s % 1000
            r += 1
            snap = (r, tot)
