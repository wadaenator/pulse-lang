buf = [0] * 64
w = 0            # samples written by core 0 (published after the slot is filled)

def handle(msg, a, now):
    global w
    if msg == 'sample':
        buf[w & 63] = a[0]
        w = w + 1

def core1():
    P = 1048573
    r = 0
    b = buf
    while True:
        if r != w:
            s = b[r & 63]
            j = 0
            while j < 14:
                s = (s * 33 + (s >> 5) + j) % P
                j += 1
            act('out', s % 100000)
            r += 1
