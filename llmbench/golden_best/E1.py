# Each core sums half. Within 32 neighbours y >> 5 is constant, so the inner round's argument just steps by 33.
job = [0, 0]    # base, sequence number (core 0 writes the number last)
done = [0, 0]   # core 1's half, sequence number (core 1 writes the number last)

def part(y, end):
    s = 0
    while y < end:
        c = (y >> 5) + 7
        e = ((y >> 5) + 1) << 5
        if e > end:
            e = end
        for t in range(y * 33 + c, e * 33 + c, 33):
            t %= 1048573
            s += (t * 33 + (t >> 5) + 7) % 1048573 % 1009
        y = e
    return s

def handle(msg, a, now):
    b = a[0]
    q = job[1] + 1
    job[0] = b
    job[1] = q
    s = part(b, b + 1000)
    while done[1] != q:
        pass
    act('sum', s + done[0])

def core1():
    seen = 0
    while True:
        q = job[1]
        if q != seen:
            seen = q
            b = job[0]
            done[0] = part(b + 1000, b + 2000)
            done[1] = q
