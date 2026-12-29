scene = [100] * 50
best = 0
where = 25

def handle(msg, a, now):
    global best, where
    if msg == 'patch':
        i = a[0]
        light = a[1]
        j = (i + 40) % 50
        w = 20
        c = 0
        while w > 0:
            v = light - scene[j]
            if v < 0:
                v = -v
            c += v * w
            w -= 1
            j += 3
            if j >= 50:
                j -= 50
        scene[i] = light
        if c > best:
            best = c
            where = i
        if i == 49:
            act('look', where)
            best = 0
