buf = [0] * 9
s = [0] * 9
pos = 0
n = 0

def handle(msg, a, now):
    global pos, n
    buf[pos] = a[0]
    pos += 1
    if pos == 9:
        pos = 0
    n += 1
    if n == 10:
        n = 0
        i = 0
        while i < 9:
            v = buf[i]
            j = i
            while j > 0 and s[j - 1] > v:
                s[j] = s[j - 1]
                j -= 1
            s[j] = v
            i += 1
        act('median', s[4])
