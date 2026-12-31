#include "bench.h"
#include <stdatomic.h>

#define CAP 1024
static int32_t ring[CAP];
static atomic_uint head = 0;   /* written by core 0 */
static atomic_uint tail = 0;   /* written by core 1 */

static int32_t F(int32_t v) {
    int32_t s = v;
    for (int32_t j = 0; j < 700; j++) s = (s * 33 + s / 32 + j) % 1048573;
    return s % 100000;
}

void core1_main(void) {
    for (;;) {
        unsigned t = atomic_load_explicit(&tail, memory_order_relaxed);
        unsigned h = atomic_load_explicit(&head, memory_order_acquire);
        if (t != h) {
            int32_t v = ring[t % CAP];
            atomic_store_explicit(&tail, t + 1, memory_order_release);
            act(ACT_OUT, F(v));
        }
    }
}

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_SAMPLE) {
        unsigned h = atomic_load_explicit(&head, memory_order_relaxed);
        unsigned t = atomic_load_explicit(&tail, memory_order_acquire);
        if (h - t >= CAP) return; /* full: cannot happen with these rates */
        ring[h % CAP] = a[0];
        atomic_store_explicit(&head, h + 1, memory_order_release);
    }
}
