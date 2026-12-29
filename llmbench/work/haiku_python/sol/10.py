scene = [100] * 50
best = 0
where = 25

def handle(msg, a, now):
    global best, where
    if msg == 'patch':
        i, light = a[0], a[1]
        contrast = 0
        for k in range(20):
            diff = light - scene[(i + 3 * k + 40) % 50]
            if diff < 0:
                diff = -diff
            contrast += diff * (20 - k)
        scene[i] = light
        if contrast > best:
            best = contrast
            where = i
        if i == 49:
            act('look', where)
            best = 0
