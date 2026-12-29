state = 0
count = 0

def handle(msg, a, now):
    global state, count
    if msg == 'button':
        level = a[0]
        if level == state:
            count = 0
            return
        count += 1
        if count >= 20:
            state = level
            count = 0
            if level == 1:
                act('press', 1)
            else:
                act('release', 0)
