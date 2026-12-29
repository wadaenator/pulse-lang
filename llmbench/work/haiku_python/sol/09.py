energy = 100
busy_until = 0

def handle(msg, a, now):
    global energy, busy_until
    if msg == 'energy':
        energy = a[0]
    elif msg == 'mouse':
        d = a[0]
        if energy < 80 and now >= busy_until:
            direction = 1 if d >= 0 else -1
            ad = d if d >= 0 else -d
            if ad < 90:
                act('pounce', direction)
                busy_until = now + 350
            else:
                act('walk', direction)
