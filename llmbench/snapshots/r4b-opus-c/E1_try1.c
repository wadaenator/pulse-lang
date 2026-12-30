#include "bench.h"
#include <stdatomic.h>

static atomic_int job_seq = 0;
static atomic_int job_base = 0;
static atomic_int part0 = 0, part1 = 0;
static atomic_int done = 0;

static inline int32_t mm(int32_t s, int32_t j) {
    return (int32_t)(((int64_t)s * 33 + s / 32 + j) % 1048573);
}

static int32_t partial(int32_t base, int32_t k0, int32_t k1) {
    int32_t sum = 0;
    for (int32_t k = k0; k < k1; k++) {
        int32_t v = mm(mm(base + k, 7), 7);
        sum += v % 1009;
    }
    return sum;
}

#define SPLIT 50000

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg != MSG_BLOCK) return;
    atomic_store(&job_base, a[0]);
    atomic_store(&done, 0);
    atomic_fetch_add(&job_seq, 1);
    int32_t s0 = partial(a[0], 0, SPLIT);
    atomic_store(&part0, s0);
    if (atomic_fetch_add(&done, 1) == 1)
        act(ACT_SUM, atomic_load(&part0) + atomic_load(&part1));
}

void core1_main(void) {
    int last = 0;
    for (;;) {
        int s = atomic_load(&job_seq);
        if (s == last) continue;
        last = s;
        int32_t base = atomic_load(&job_base);
        int32_t s1 = partial(base, SPLIT, 100000);
        atomic_store(&part1, s1);
        if (atomic_fetch_add(&done, 1) == 1)
            act(ACT_SUM, atomic_load(&part0) + atomic_load(&part1));
    }
}
