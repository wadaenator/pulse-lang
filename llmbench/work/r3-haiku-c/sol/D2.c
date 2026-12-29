#include "bench.h"

/* Core 0: forward each sample to core 1 (single producer, single consumer, so order is kept). */

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_SAMPLE) {
        bench_send((uint32_t)a[0]);
    }
}

/* Core 1: filter each sample and emit out, in arrival order. */
void core1_main(void) {
    for (;;) {
        uint32_t w;
        if (bench_recv(&w)) {
            int32_t v = (int32_t)w;
            int32_t f = 0;
            for (int32_t j = 0; j < 100; j++) {
                int32_t t = (v + j * j) % 101;
                f += t * (j % 5 + 1);
            }
            act(ACT_OUT, f);
        }
    }
}
