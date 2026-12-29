# R4: serial packet parser. States: 0 idle, 1 length, 2 data, 3 checksum.
state = 0
L = 0
cnt = 0
s = 0

def handle(msg, a, now):
    global state, L, cnt, s
    if msg != 'byte':
        return
    b = a[0]
    if b == 255:
        # a start byte always begins a new packet
        state = 1
        return
    if state == 0:
        return
    if state == 1:
        if b == 0 or b > 16:
            act('bad', 0)
            state = 0
        else:
            L = b
            cnt = 0
            s = 0
            state = 2
    elif state == 2:
        s += b
        cnt += 1
        if cnt == L:
            state = 3
    else:
        if b == s % 255:
            act('packet', s)
        else:
            act('bad', L)
        state = 0
