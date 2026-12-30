#include "bench.h"
#include <stdatomic.h>

#define QN 256
static atomic_int q[QN];
static atomic_int q_head = 0; /* written by core 0 */
static atomic_int q_tail = 0; /* written by core 1 */

static int32_t tot_n = 0, tot_sum = 0; /* protected by bench_lock */
static atomic_int done_n = 0;            /* published count, for waiting */
static int32_t stime[QN];                /* core 0 only: arrival time of each sample */

static int32_t G(int32_t v) {
    int32_t s = v;
    for (int32_t j = 0; j < 1800; j++) {
        s = (s * 33 + s / 32 + j) % 1048573;
    }
    return s % 1000;
}

void handle(int msg, const int32_t *a, int32_t now) {
    if (msg == MSG_SAMPLE) {
        int h = atomic_load_explicit(&q_head, memory_order_relaxed);
        atomic_store_explicit(&q[h % QN], a[0], memory_order_relaxed);
        stime[h % QN] = now;
        atomic_store_explicit(&q_head, h + 1, memory_order_release);
    } else if (msg == MSG_QUERY) {
        int32_t n, t;
        int c = atomic_load_explicit(&q_head, memory_order_relaxed);
        int lim = 0;
        while (c > 0 && lim < QN - 1 && stime[(c - 1) % QN] > now - 2) { c--; lim++; }
        /* samples older than 2 ms must be counted; on the chip core 1 is
           already past them, so this normally does not wait at all */
        while (atomic_load_explicit(&done_n, memory_order_acquire) < c) { }
        bench_lock();
        n = tot_n;
        t = tot_sum;
        bench_unlock();
        act(ACT_N, n);
        act(ACT_TOTAL, t);
    }
}

void core1_main(void) {
    int tail = 0;
    for (;;) {
        int h = atomic_load_explicit(&q_head, memory_order_acquire);
        if (h == tail) continue;
        int32_t v = atomic_load_explicit(&q[tail % QN], memory_order_relaxed);
        int32_t g = G(v);
        tail++;
        atomic_store_explicit(&q_tail, tail, memory_order_release);
        bench_lock();
        tot_n += 1;
        tot_sum += g;
        bench_unlock();
        atomic_store_explicit(&done_n, tail, memory_order_release);
    }
}
