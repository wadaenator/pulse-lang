#include <stdatomic.h>
#include "bench.h"

static inline uint32_t m(uint32_t s, uint32_t j) {
    uint32_t x = s * 33u + (s >> 5) + j;
    uint32_t q = x >> 20;              /* at most 1 below x / 1048573 */
    uint32_t r = x - q * 1048573u;
    return r >= 1048573u ? r - 1048573u : r;
}

#define CAP 64u
static int32_t ring[CAP];
static atomic_uint head, tail;
static int32_t n = 0, total = 0;       /* guarded by the lock */

void core1_main(void) {
    unsigned t = 0;
    for (;;) {
        if (atomic_load_explicit(&head, memory_order_acquire) == t) continue;
        uint32_t s = (uint32_t)ring[t % CAP];
        t++;
        atomic_store_explicit(&tail, t, memory_order_release);
        for (uint32_t j = 0; j < 1800; j++) s = m(s, j);
        bench_lock();
        n += 1;
        total += (int32_t)(s % 1000u);
        bench_unlock();
    }
}

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_SAMPLE) {
        unsigned h = atomic_load_explicit(&head, memory_order_relaxed);
        if (h - atomic_load_explicit(&tail, memory_order_acquire) < CAP) {
            ring[h % CAP] = a[0];
            atomic_store_explicit(&head, h + 1, memory_order_release);
        }
    } else if (msg == MSG_QUERY) {
        bench_lock();
        int32_t cn = n, ct = total;
        bench_unlock();
        act(ACT_N, cn);
        act(ACT_TOTAL, ct);
    }
}
