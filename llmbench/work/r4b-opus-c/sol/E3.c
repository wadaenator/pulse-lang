#include "bench.h"
#include <stdatomic.h>

#define QN 256   /* power of two; a burst is 32 */
static atomic_int q[QN];
static atomic_int q_head = 0;   /* written by core 0 only */

static int32_t F(int32_t v) {
    int32_t s = v;
    for (int32_t j = 0; j < 700; j++)
        s = (s * 33 + s / 32 + j) % 1048573;
    return s % 100000;
}

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_SAMPLE) {
        int h = atomic_load_explicit(&q_head, memory_order_relaxed);
        atomic_store_explicit(&q[h & (QN - 1)], a[0], memory_order_relaxed);
        atomic_store_explicit(&q_head, h + 1, memory_order_release);
    }
}

void core1_main(void) {
    int t = 0;
    for (;;) {
        int h = atomic_load_explicit(&q_head, memory_order_acquire);
        while (t != h) {
            int32_t v = atomic_load_explicit(&q[t & (QN - 1)], memory_order_relaxed);
            act(ACT_OUT, F(v));
            t++;
        }
    }
}
