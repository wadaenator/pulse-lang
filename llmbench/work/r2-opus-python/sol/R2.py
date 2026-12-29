buf = [0] * 9
tmp = [0] * 9
pos = 0
cnt = 0

def handle(msg, a, now):
    global pos, cnt
    if msg != 'sample':
        return
    buf[pos] = a[0]
    pos += 1
    if pos == 9:
        pos = 0
    cnt += 1
    if cnt == 10:
        cnt = 0
        for i in range(9):
            tmp[i] = buf[i]
        for i in range(1, 9):
            x = tmp[i]
            j = i - 1
            while j >= 0 and tmp[j] > x:
                tmp[j + 1] = tmp[j]
                j -= 1
            tmp[j + 1] = x
        act('median', tmp[4])
