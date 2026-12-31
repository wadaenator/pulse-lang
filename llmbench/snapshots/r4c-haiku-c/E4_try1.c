#include "bench.h"
#include <stdatomic.h>

/* Core 0 only acks touches and appends samples (id, v, arrival time) to a
   queue that never wraps. Core 1 takes the oldest waiting sample; a sample
   that is already too old to finish within 20 ms is dropped, and the rest
   are computed and sent. */

#define E4_CAP 16384
#define E4_MAX_AGE_US 17000u     /* start work only if the sample is younger than this */

static int32_t  e4_id[E4_CAP];   /* written by core 0 before e4_in_n is published */
static int32_t  e4_v[E4_CAP];
static uint32_t e4_arr[E4_CAP];  /* arrival time in microseconds */
static atomic_int e4_in_n;       /* samples published by core 0 */

static int32_t e4_m(int32_t s, int32_t j) {
    return (s * 33 + s / 32 + j) % 1048573;
}

static int32_t e4_G(int32_t v) {
    int32_t s = v;
    for (int32_t j = 0; j < 1800; j++) {
        s = e4_m(s, j);
    }
    return s % 1000;
}

void core1_main(void) {
    int32_t done = 0;
    for (;;) {
        int32_t avail = atomic_load(&e4_in_n);
        if (done >= avail) continue;

        uint32_t now = bench_time_us();
        if (now - e4_arr[done] <= E4_MAX_AGE_US) {
            int32_t g = e4_G(e4_v[done]);
            act(ACT_OUT, g * 4096 + (e4_id[done] % 4096));
        }
        done++;
    }
}

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_TOUCH) {
        act(ACT_ACK, a[0]);
    } else if (msg == MSG_SAMPLE) {
        int32_t n = atomic_load(&e4_in_n);
        if (n < E4_CAP) {
            e4_id[n] = a[0];
            e4_v[n] = a[1];
            e4_arr[n] = bench_time_us();
            atomic_store(&e4_in_n, n + 1);
        }
    }
}
