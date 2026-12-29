n = 0
block_sum = 0

def handle(msg, a, now):
    global n, block_sum
    if msg == 'sample':
        n += 1
        block_sum += a[0]
        if n % 8 == 0:
            avg = abs(block_sum) // 8
            if block_sum < 0:
                avg = -avg
            act('avg', avg)
            block_sum = 0
