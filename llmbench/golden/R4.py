st = 0
ln = 0
got = 0
sm = 0
def handle(msg, a, now):
    global st, ln, got, sm
    b = a[0]
    if b == 255:
        st = 1; return
    if st == 1:
        if b < 1 or b > 16:
            act('bad', 0); st = 0
        else:
            ln = b; got = 0; sm = 0; st = 2
    elif st == 2:
        sm += b; got += 1
        if got == ln: st = 3
    elif st == 3:
        if sm % 255 == b: act('packet', sm)
        else: act('bad', ln)
        st = 0
