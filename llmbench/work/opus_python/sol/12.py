y = 0
hold = 0

def handle(msg, a, now):
    global y, hold
    if msg == 'raw':
        prev = y
        dlt = a[0] - y
        q = abs(dlt) // 4
        if dlt < 0:
            q = -q
        y = y + q
        if prev < 500 and y >= 500 and now >= hold:
            act('trigger', y)
            hold = now + 100
