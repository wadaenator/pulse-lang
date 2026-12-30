# Single-writer slots: core 0 writes job, core 1 writes done; each writes the value before the sequence number.
K = 2000
job = [0, 0]   # base, seq
done = [0, 0]  # half, seq

def part(b, lo, hi):
    s = 0
    for k in range(lo, hi):
        x = b + k
        x = (x * 33 + x // 32 + 7) % 1048573
        x = (x * 33 + x // 32 + 7) % 1048573
        s += x % 1009
    return s

def handle(msg, a, now):
    seq = job[1] + 1
    job[0] = a[0]
    job[1] = seq
    s = part(a[0], 0, K // 2)
    while done[1] != seq:
        pass
    act('sum', s + done[0])

def core1():
    seen = 0
    while True:
        seq = job[1]
        if seq != seen:
            done[0] = part(job[0], K // 2, K)
            done[1] = seq
            seen = seq
