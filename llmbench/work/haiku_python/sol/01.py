state = 0
count = 0

def handle(msg, a, now):
    global state, count
    if msg == 'button':
        s = a[0]
        if s == state:
            count = 0
        else:
            count += 1
            if count >= 20:
                state = s
                count = 0
                if s == 1:
                    act('press', 1)
                else:
                    act('release', 0)
