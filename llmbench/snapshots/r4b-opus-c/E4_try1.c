#include "bench.h"
#include <stdatomic.h>

/* Deque of waiting samples, protected by bench_lock.
   Core 0 pushes on top; core 1 takes the newest from the top and
   drops the oldest from the bottom when they can no longer finish in time
   or when the deque is full. */
#define DN 128
typedef struct { int32_t id; int32_t v; uint32_t t_us; } item_t;
static item_t dq[DN];
static int32_t dq_lo = 0, dq_hi = 0;   /* indices grow; slot = index % DN */
static atomic_int pushes = 0;          /* hint for core 1: something was pushed */

#define LATEST_START_US 19400  /* start G at most this long after arrival */

static int32_t G(int32_t v) {
    int32_t s = v;
    for (int32_t j = 0; j < 1800; j++)
        s = (s * 33 + s / 32 + j) % 1048573;
    return s % 1000;
}

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_TOUCH) {
        act(ACT_ACK, a[0]);
    } else if (msg == MSG_SAMPLE) {
        uint32_t t = bench_time_us();
        bench_lock();
        if (dq_hi - dq_lo >= DN) dq_lo++;          /* full: drop the oldest */
        item_t *it = &dq[dq_hi % DN];
        it->id = a[0];
        it->v = a[1];
        it->t_us = t;
        dq_hi++;
        bench_unlock();
        atomic_fetch_add_explicit(&pushes, 1, memory_order_release);
    }
}

void core1_main(void) {
    int seen = 0, was_empty = 1;
    for (;;) {
        if (was_empty) {
            int p = atomic_load_explicit(&pushes, memory_order_acquire);
            if (p == seen) continue;                 /* nothing new: spin without the lock */
            seen = p;
        }
        int have = 0;
        item_t it = {0, 0, 0};
        uint32_t now_us = bench_time_us();
        bench_lock();
        while (dq_lo < dq_hi &&
               (int32_t)(now_us - dq[dq_lo % DN].t_us) > LATEST_START_US)
            dq_lo++;                                 /* too old: drop */
        if (dq_lo < dq_hi) {
            dq_hi--;
            it = dq[dq_hi % DN];                     /* newest waiting */
            have = 1;
        }
        was_empty = !have;
        bench_unlock();
        if (have) {
            int32_t g = G(it.v);
            act(ACT_OUT, g * 4096 + (it.id % 4096));
        }
    }
}
