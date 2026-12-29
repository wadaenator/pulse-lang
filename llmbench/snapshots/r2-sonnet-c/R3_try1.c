#include "bench.h"

#define TOTAL 2000
#define CHUNK 100

static int32_t base = 0, k = TOTAL, sum = 0;

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_TOUCH) {
        act(ACT_ACK, a[0]);
    } else if (msg == MSG_BLOCK) {
        base = a[0];
        k = 0;
        sum = 0;
    } else if (msg == MSG_TICK && k < TOTAL) {
        int32_t end = k + CHUNK;
        for (; k < end; k++) {
            int32_t r = (int32_t)(((int64_t)base + k * k) % 1009);
            sum += r * (k % 7 + 1);
        }
        if (k >= TOTAL) act(ACT_SUM, sum);
    }
}
