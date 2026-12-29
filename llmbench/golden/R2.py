w = [0] * 9
n = 0
def handle(msg, a, now):
    global n
    w[n % 9] = a[0]; n += 1
    if n % 10 == 0:
        act('median', sorted(w)[4])
