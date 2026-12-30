#include <stdatomic.h>
#include "bench.h"

static atomic_int req;          /* block number published by core 0 */
static atomic_int done;         /* block number finished by core 1 */
static int32_t job_base;        /* written before req, read after it */
static int32_t job_sum;         /* written before done, read after it */

static inline uint32_t m(uint32_t s, uint32_t j) {
    return (s * 33u + s / 32u + j) % 1048573u;
}

static int32_t part(int32_t base, int32_t from, int32_t to) {
    int32_t sum = 0;
    for (int32_t k = from; k < to; k++)
        sum += (int32_t)(m(m((uint32_t)(base + k), 7), 7) % 1009u);
    return sum;
}

void core1_main(void) {
    int seen = 0;
    for (;;) {
        int r = atomic_load(&req);
        if (r != seen) {
            seen = r;
            job_sum = part(job_base, 50000, 100000);
            atomic_store(&done, r);
        }
    }
}

void handle(int msg, const int32_t *a, int32_t now) {
    static int n = 0;
    (void)now;
    if (msg != MSG_BLOCK) return;
    job_base = a[0];
    n++;
    atomic_store(&req, n);
    int32_t mine = part(a[0], 0, 50000);
    while (atomic_load(&done) != n) { }
    act(ACT_SUM, mine + job_sum);
}
