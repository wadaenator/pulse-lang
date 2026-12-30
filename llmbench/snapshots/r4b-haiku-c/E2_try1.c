#include "bench.h"
#include <stdatomic.h>

/* Core 0 receives samples into a ring and answers queries from a seqlock-protected
   snapshot (N, TOTAL) published by core 1, which computes G for each sample. */

#define RING 256
#define MASK 255

static int32_t buf[RING];          /* written by core 0, read by core 1 */
static atomic_int wr;              /* count of samples written by core 0 */
static atomic_int consumed;        /* count of samples core 1 has finished reading */
static int32_t wr_local = 0;       /* core 0 only */

static atomic_int seq;             /* seqlock: odd while core 1 is publishing */
static atomic_int pub_n;
static atomic_int pub_t;

static int32_t mm(int32_t s, int32_t j) {
    return (s * 33 + s / 32 + j) % 1048573;
}

static int32_t G(int32_t v) {
    int32_t s = v;
    for (int32_t j = 0; j < 1800; j++) s = mm(s, j);
    return s % 1000;
}

void core1_main(void) {
    int32_t last = 0;   /* samples processed */
    int32_t n = 0;      /* N */
    int32_t t = 0;      /* TOTAL */
    for (;;) {
        int32_t w = atomic_load(&wr);
        if (last == w) continue;
        int32_t v = buf[last & MASK];
        last = last + 1;
        atomic_store(&consumed, last);
        int32_t g = G(v);
        n = n + 1;
        t = t + g;
        atomic_store(&seq, 2 * n - 1);   /* odd: publishing */
        atomic_store(&pub_n, n);
        atomic_store(&pub_t, t);
        atomic_store(&seq, 2 * n);       /* even: stable */
    }
}

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_SAMPLE) {
        if (wr_local - atomic_load(&consumed) >= RING) return;  /* cannot happen in practice */
        buf[wr_local & MASK] = a[0];
        wr_local = wr_local + 1;
        atomic_store(&wr, wr_local);
    } else if (msg == MSG_QUERY) {
        int32_t n, t, s1, s2;
        for (;;) {
            s1 = atomic_load(&seq);
            if (s1 & 1) continue;
            n = atomic_load(&pub_n);
            t = atomic_load(&pub_t);
            s2 = atomic_load(&seq);
            if (s1 == s2) break;
        }
        act(ACT_N, n);
        act(ACT_TOTAL, t);
    }
}
