#include "bench.h"

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_SAMPLE) bench_send((uint32_t)a[0]);
}

void core1_main(void) {
    for (;;) {
        uint32_t w;
        if (!bench_recv(&w)) continue;
        int32_t v = (int32_t)w, f = 0;
        for (int32_t j = 0; j < 100; j++)
            f += ((v + j * j) % 101) * (j % 5 + 1);
        act(ACT_OUT, f);
    }
}
