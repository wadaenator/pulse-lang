#include "bench.h"
#include <stdatomic.h>

#define CAP 1024
static int32_t ring[CAP];
static atomic_uint head = 0;   /* written by core 0 */
static atomic_uint tail = 0;   /* written by core 1 */

static int32_t N = 0;          /* protected by bench_lock */
static int32_t TOTAL = 0;

static int32_t G(int32_t v) {
    int32_t s = v;
    for (int32_t j = 0; j < 1800; j++) s = (s * 33 + s / 32 + j) % 1048573;
    return s % 1000;
}

void core1_main(void) {
    for (;;) {
        unsigned t = atomic_load_explicit(&tail, memory_order_relaxed);
        unsigned h = atomic_load_explicit(&head, memory_order_acquire);
        if (t != h) {
            int32_t v = ring[t % CAP];
            atomic_store_explicit(&tail, t + 1, memory_order_release);
            int32_t g = G(v);
            bench_lock();
            N++;
            TOTAL += g;
            bench_unlock();
        }
    }
}

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_SAMPLE) {
        unsigned h = atomic_load_explicit(&head, memory_order_relaxed);
        ring[h % CAP] = a[0];
        atomic_store_explicit(&head, h + 1, memory_order_release);
    } else if (msg == MSG_QUERY) {
        bench_lock();
        int32_t n = N, t = TOTAL;
        bench_unlock();
        act(ACT_N, n);
        act(ACT_TOTAL, t);
    }
}
