phase = 0
waiting = 0
count = 0

def enter(p):
    global phase, count
    phase = p
    count = 0
    act('light', p)

def handle(msg, a, now):
    global waiting, count
    if msg == 'request':
        waiting = 1
    elif msg == 'tick':
        count += 1
        if phase == 0:
            if waiting and count >= 50:
                enter(1)
        elif phase == 1:
            if count >= 20:
                waiting = 0
                enter(2)
        elif count >= 40:
            enter(0)
