state = 0
cnt = 0

def handle(msg, a, now):
    global state, cnt
    if msg == 'button':
        v = a[0]
        if v != state:
            cnt += 1
            if cnt >= 20:
                state = v
                cnt = 0
                if v == 1:
                    act('press', 1)
                else:
                    act('release', 0)
        else:
            cnt = 0
