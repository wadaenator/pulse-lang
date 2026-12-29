last = 0

def handle(msg, a, now):
    global last
    if msg == 'sensors':
        l, c, r = a[0], a[1], a[2]
        x = (r - l) * 60
        steer = abs(x) // 1000
        if x < 0:
            steer = -steer
        if c > 700:
            steer = abs(steer) // 2 * (1 if steer >= 0 else -1)
        if steer != last:
            last = steer
            act('steer', steer)
