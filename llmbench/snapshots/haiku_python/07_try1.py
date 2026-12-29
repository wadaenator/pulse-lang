phase = 0
waiting = 0
cnt = 0

def handle(msg, a, now):
    global phase, waiting, cnt
    if msg == 'request':
        waiting = 1
    elif msg == 'tick':
        cnt += 1
        if phase == 0:
            if waiting == 1 and cnt >= 50:
                phase = 1
                cnt = 0
                act('light', 1)
        elif phase == 1:
            if cnt >= 20:
                phase = 2
                cnt = 0
                waiting = 0
                act('light', 2)
        else:
            if cnt >= 40:
                phase = 0
                cnt = 0
                act('light', 0)
