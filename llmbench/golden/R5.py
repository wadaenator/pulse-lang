ex = [-1] * 8
def handle(msg, a, now):
    if msg == 'start':
        ex[a[0]] = now + a[1]
    elif msg == 'cancel':
        ex[a[0]] = -1
    else:
        for i in range(8):
            if ex[i] >= 0 and ex[i] <= now:
                act('expired', i); ex[i] = -1
