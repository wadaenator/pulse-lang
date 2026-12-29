# R2: median of the last 9 samples, reported after every 10th sample.
buf = [0] * 9
tmp = [0] * 9
idx = 0
cnt = 0

def handle(msg, a, now):
    global idx, cnt
    if msg != 'sample':
        return
    buf[idx] = a[0]
    idx = (idx + 1) % 9
    cnt += 1
    if cnt % 10 == 0:
        for i in range(9):
            tmp[i] = buf[i]
        # insertion sort of the 9 values, in place
        for i in range(1, 9):
            v = tmp[i]
            j = i - 1
            while j >= 0 and tmp[j] > v:
                tmp[j + 1] = tmp[j]
                j -= 1
            tmp[j + 1] = v
        act('median', tmp[4])
