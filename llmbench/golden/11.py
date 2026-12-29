w = [0] * 32
n = 0
def handle(msg, a, now):
    global n
    w[n % 32] = a[0]; n += 1
    if n % 16 == 0:
        act('max', max(w[:min(n, 32)]))
