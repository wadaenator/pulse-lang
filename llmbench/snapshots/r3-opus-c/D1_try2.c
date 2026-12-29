#include "bench.h"

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_TOUCH) {
        act(ACT_ACK, a[0]);
    } else if (msg == MSG_BLOCK) {
        bench_send((uint32_t)a[0]);
    }
}

void core1_main(void) {
    for (;;) {
        uint32_t v;
        if (bench_recv(&v)) {
            int32_t base = (int32_t)v;
            int32_t s = 0;
            for (int32_t k = 0; k < 2000; k++) {
                s += ((base + k * k) % 1009) * (k % 7 + 1);
            }
            act(ACT_SUM, s);
        }
    }
}
