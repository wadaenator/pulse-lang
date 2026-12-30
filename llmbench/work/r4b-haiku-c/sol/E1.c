#include "bench.h"
#include <stdatomic.h>

/* Core 0 computes k = 0..49999, core 1 computes k = 50000..99999 of each block. */

static atomic_int req_seq;   /* incremented by core 0 for each block */
static atomic_int req_base;  /* base of the block requested by req_seq */
static atomic_int res_seq;   /* sequence number core 1 has finished */
static atomic_int res_val;   /* core 1's half of that block's sum */
static int32_t seq_counter = 0;

static int32_t mm(int32_t s, int32_t j) {
    return (s * 33 + s / 32 + j) % 1048573;
}

static int32_t part(int32_t base, int32_t lo, int32_t hi) {
    int32_t acc = 0;
    for (int32_t k = lo; k < hi; k++) {
        int32_t x = mm(mm(base + k, 7), 7);
        acc += x % 1009;
    }
    return acc;
}

void core1_main(void) {
    int32_t last = 0;
    for (;;) {
        int32_t r = atomic_load(&req_seq);
        if (r == last) continue;
        last = r;
        int32_t b = atomic_load(&req_base);
        atomic_store(&res_val, part(b, 50000, 100000));
        atomic_store(&res_seq, r);
    }
}

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_BLOCK) {
        int32_t b = a[0];
        seq_counter = seq_counter + 1;
        atomic_store(&req_base, b);
        atomic_store(&req_seq, seq_counter);
        int32_t s = part(b, 0, 50000);
        while (atomic_load(&res_seq) != seq_counter) {
            /* wait for core 1's half */
        }
        s += atomic_load(&res_val);
        act(ACT_SUM, s);
    }
}
