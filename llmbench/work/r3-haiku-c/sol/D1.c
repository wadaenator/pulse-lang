#include "bench.h"
#include <stdatomic.h>

/* Core 0: touches are answered immediately; blocks are handed to core 1. */

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_TOUCH) {
        act(ACT_ACK, a[0]);
    } else if (msg == MSG_BLOCK) {
        bench_send((uint32_t)a[0]);
    }
}

/* Core 1: compute the checksum for each block, in arrival order. */
void core1_main(void) {
    for (;;) {
        uint32_t base;
        if (bench_recv(&base)) {
            int32_t b = (int32_t)base;
            int32_t s = 0;
            for (int32_t k = 0; k < 2000; k++) {
                int32_t t = (b + k * k) % 1009;
                s += t * (k % 7 + 1);
            }
            act(ACT_SUM, s);
        }
    }
}
