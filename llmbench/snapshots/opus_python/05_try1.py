cnt = 0
s = 0

def handle(msg, a, now):
    global cnt, s
    if msg == 'sample':
        s += a[0]
        cnt += 1
        if cnt == 8:
            q = abs(s) // 8
            if s < 0:
                q = -q
            act('avg', q)
            cnt = 0
            s = 0
