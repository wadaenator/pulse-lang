y = 0
hold = 0

def handle(msg, a, now):
    global y, hold
    if msg == 'raw':
        prev = y
        n = a[0] - y
        q = abs(n) // 4
        if n < 0:
            q = -q
        y += q
        if prev < 500 and y >= 500 and now >= hold:
            act('trigger', y)
            hold = now + 100
