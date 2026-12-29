energy = 100
busy = 0

def handle(msg, a, now):
    global energy, busy
    if msg == 'energy':
        energy = a[0]
    elif msg == 'mouse':
        if energy < 80 and now >= busy:
            d = a[0]
            way = 1 if d >= 0 else -1
            if abs(d) < 90:
                act('pounce', way)
                busy = now + 350
            else:
                act('walk', way)
