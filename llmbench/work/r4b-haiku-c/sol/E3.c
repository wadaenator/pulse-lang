#include "bench.h"
#include <stdatomic.h>

/* Core 0 only queues the samples; core 1 filters them in order and does the outs. */

#define RING 256
#define MASK 255

static int32_t buf[RING];       /* written by core 0, read by core 1 */
static atomic_int wr;           /* samples queued by core 0 */
static atomic_int consumed;     /* samples taken by core 1 */
static int32_t wr_local = 0;    /* core 0 only */

static int32_t mm(int32_t s, int32_t j) {
    return (s * 33 + s / 32 + j) % 1048573;
}

static int32_t F(int32_t v) {
    int32_t s = v;
    for (int32_t j = 0; j < 700; j++) s = mm(s, j);
    return s % 100000;
}

void core1_main(void) {
    int32_t last = 0;
    for (;;) {
        int32_t w = atomic_load(&wr);
        while (last < w) {
            int32_t v = buf[last & MASK];
            last = last + 1;
            atomic_store(&consumed, last);
            act(ACT_OUT, F(v));
        }
    }
}

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_SAMPLE) {
        if (wr_local - atomic_load(&consumed) >= RING) return;  /* cannot happen in practice */
        buf[wr_local & MASK] = a[0];
        wr_local = wr_local + 1;
        atomic_store(&wr, wr_local);
    }
}
