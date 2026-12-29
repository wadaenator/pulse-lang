count = 0
total = 0

def handle(msg, a, now):
    global count, total
    if msg == 'sample':
        total += a[0]
        count += 1
        if count == 8:
            q = abs(total) // 8
            if total < 0:
                q = -q
            act('avg', q)
            count = 0
            total = 0
