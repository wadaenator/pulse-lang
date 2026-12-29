scene = [100] * 50
best = 0
where = 25

def handle(msg, a, now):
    global best, where
    if msg == 'patch':
        i = a[0]
        light = a[1]
        c = 0
        idx = (i + 40) % 50
        w = 20
        k = 0
        while k < 20:
            c += abs(light - scene[idx]) * w
            idx += 3
            if idx >= 50:
                idx -= 50
            w -= 1
            k += 1
        scene[i] = light
        if c > best:
            best = c
            where = i
        if i == 49:
            act('look', where)
            best = 0
