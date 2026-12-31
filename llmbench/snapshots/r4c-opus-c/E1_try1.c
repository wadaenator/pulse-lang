#include "bench.h"
#include <stdatomic.h>

static atomic_int job_seq = 0;
static atomic_int done_seq = 0;
static atomic_int job_base = 0;
static atomic_int half_res = 0;

static inline int32_t mm(int32_t s, int32_t j) {
    return (s * 33 + s / 32 + j) % 1048573;
}

static int32_t part(int32_t base, int32_t k0, int32_t k1) {
    int32_t sum = 0;
    for (int32_t k = k0; k < k1; k++) {
        int32_t s = mm(mm(base + k, 7), 7);
        sum += s % 1009;
    }
    return sum;
}

#define SPLIT 50000

void core1_main(void) {
    int seen = 0;
    for (;;) {
        int j = atomic_load(&job_seq);
        if (j != seen) {
            seen = j;
            int32_t b = atomic_load(&job_base);
            int32_t r = part(b, SPLIT, 100000);
            atomic_store(&half_res, r);
            atomic_store(&done_seq, j);
        }
    }
}

static int my_seq = 0;

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_BLOCK) {
        my_seq++;
        atomic_store(&job_base, a[0]);
        atomic_store(&job_seq, my_seq);
        int32_t r0 = part(a[0], 0, SPLIT);
        while (atomic_load(&done_seq) != my_seq) { }
        act(ACT_SUM, r0 + atomic_load(&half_res));
    }
}
