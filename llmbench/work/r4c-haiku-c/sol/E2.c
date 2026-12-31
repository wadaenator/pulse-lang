#include "bench.h"
#include <stdatomic.h>

/* Core 0 stores each reading in a ring and publishes the count.
   Core 1 computes G for each reading in order and updates N and TOTAL
   under bench_lock. A query reads N and TOTAL together under the lock. */

#define E2_CAP 16384            /* more than the largest test (12000 messages) */

static int32_t e2_v[E2_CAP];    /* written by core 0 before e2_in_n is published */
static atomic_int e2_in_n;      /* samples published by core 0 */
static int32_t e2_N = 0;        /* guarded by bench_lock */
static int32_t e2_TOTAL = 0;    /* guarded by bench_lock */

static int32_t e2_m(int32_t s, int32_t j) {
    return (s * 33 + s / 32 + j) % 1048573;
}

static int32_t e2_G(int32_t v) {
    int32_t s = v;
    for (int32_t j = 0; j < 1800; j++) {
        s = e2_m(s, j);
    }
    return s % 1000;
}

void core1_main(void) {
    int32_t done = 0;
    for (;;) {
        int32_t avail = atomic_load(&e2_in_n);
        while (done < avail) {
            int32_t g = e2_G(e2_v[done]);
            bench_lock();
            e2_N = e2_N + 1;
            e2_TOTAL = e2_TOTAL + g;
            bench_unlock();
            done++;
        }
    }
}

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_SAMPLE) {
        int32_t n = atomic_load(&e2_in_n);
        if (n < E2_CAP) {
            e2_v[n] = a[0];
            atomic_store(&e2_in_n, n + 1);
        }
    } else if (msg == MSG_QUERY) {
        bench_lock();
        int32_t n = e2_N;
        int32_t t = e2_TOTAL;
        bench_unlock();
        act(ACT_N, n);
        act(ACT_TOTAL, t);
    }
}
