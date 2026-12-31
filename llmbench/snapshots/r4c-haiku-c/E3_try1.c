#include "bench.h"
#include <stdatomic.h>

/* Core 0 only appends each reading to a queue. Core 1 pops readings in
   order, computes F and calls out. A queue that never wraps (the test has
   at most 12000 messages) keeps the ordering and avoids overwrite races. */

#define E3_CAP 16384

static int32_t e3_v[E3_CAP];   /* written by core 0 before e3_in_n is published */
static atomic_int e3_in_n;     /* samples published by core 0 */

static int32_t e3_m(int32_t s, int32_t j) {
    return (s * 33 + s / 32 + j) % 1048573;
}

static int32_t e3_F(int32_t v) {
    int32_t s = v;
    for (int32_t j = 0; j < 700; j++) {
        s = e3_m(s, j);
    }
    return s % 100000;
}

void core1_main(void) {
    int32_t done = 0;
    for (;;) {
        int32_t avail = atomic_load(&e3_in_n);
        while (done < avail) {
            act(ACT_OUT, e3_F(e3_v[done]));
            done++;
        }
    }
}

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg != MSG_SAMPLE) return;
    int32_t n = atomic_load(&e3_in_n);
    if (n < E3_CAP) {
        e3_v[n] = a[0];
        atomic_store(&e3_in_n, n + 1);
    }
}
