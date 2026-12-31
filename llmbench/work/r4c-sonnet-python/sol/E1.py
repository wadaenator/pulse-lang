job = [0, 0]      # job[0]: base, job[1]: sequence number (written last)
res = [0, 0]      # res[0]: core 1 half, res[1]: sequence number done (written last)

def half(k, end):
    s = 0
    while k < end:
        x = (k * 33 + (k >> 5) + 7) % 1048573
        s += ((x * 33 + (x >> 5) + 7) % 1048573) % 1009
        k += 1
    return s

def core1():
    j = job
    r = res
    seen = 0
    while True:
        n = j[1]
        if n != seen:
            seen = n
            b = j[0]
            r[0] = half(b + 1000, b + 2000)
            r[1] = n

def handle(msg, a, now):
    b = a[0]
    n = job[1] + 1
    job[0] = b
    job[1] = n
    s = half(b, b + 1000)
    while res[1] != n:
        pass
    act('sum', s + res[0])
