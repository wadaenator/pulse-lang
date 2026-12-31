#include "bench.h"
#include <stdatomic.h>

/* Core 0 publishes each block's base and a sequence number; core 1 sums the
   upper half of the range and publishes the result with the sequence number.
   Core 0 sums the lower half, waits for core 1's result and combines. */

static atomic_int e1_in_seq;   /* written by core 0 only */
static atomic_int e1_in_base;  /* written by core 0 before e1_in_seq */
static atomic_int e1_out_seq;  /* written by core 1 after e1_out_sum */
static atomic_int e1_out_sum;  /* written by core 1 */

static int32_t e1_m(int32_t s, int32_t j) {
    return (s * 33 + s / 32 + j) % 1048573;
}

static int32_t e1_half(int32_t base, int32_t from, int32_t to) {
    int32_t S = 0;
    for (int32_t k = from; k < to; k++) {
        int32_t s = e1_m(base + k, 7);
        s = e1_m(s, 7);
        S += s % 1009;
    }
    return S;
}

void core1_main(void) {
    int32_t last = 0;
    for (;;) {
        int32_t seq = atomic_load(&e1_in_seq);
        if (seq != last) {
            int32_t b = atomic_load(&e1_in_base);
            atomic_store(&e1_out_sum, e1_half(b, 50000, 100000));
            atomic_store(&e1_out_seq, seq);
            last = seq;
        }
    }
}

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg != MSG_BLOCK) return;

    int32_t seq = atomic_load(&e1_in_seq) + 1;
    atomic_store(&e1_in_base, a[0]);
    atomic_store(&e1_in_seq, seq);

    int32_t r0 = e1_half(a[0], 0, 50000);

    while (atomic_load(&e1_out_seq) != seq) {
        /* wait for core 1's half of this block */
    }
    int32_t r1 = atomic_load(&e1_out_sum);
    act(ACT_SUM, r0 + r1);
}
