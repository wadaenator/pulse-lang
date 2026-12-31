#include <stdatomic.h>
#include "bench.h"

static inline uint32_t m(uint32_t s, uint32_t j) {
    uint32_t x = s * 33u + (s >> 5) + j;
    uint32_t q = x >> 20;              /* at most 1 below x / 1048573 */
    uint32_t r = x - q * 1048573u;
    return r >= 1048573u ? r - 1048573u : r;
}

static atomic_int req, done;
static int32_t shared_base, shared_part;
static int32_t seq = 0;

static int32_t part(int32_t base, int32_t from, int32_t to) {
    uint32_t sum = 0;
    for (int32_t k = from; k < to; k++)
        sum += m(m((uint32_t)(base + k), 7), 7) % 1009u;
    return (int32_t)sum;
}

void core1_main(void) {
    int last = 0;
    for (;;) {
        int r = atomic_load_explicit(&req, memory_order_acquire);
        if (r == last) continue;
        last = r;
        shared_part = part(shared_base, 50000, 100000);
        atomic_store_explicit(&done, r, memory_order_release);
    }
}

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg != MSG_BLOCK) return;
    seq++;
    shared_base = a[0];
    atomic_store_explicit(&req, seq, memory_order_release);
    int32_t mine = part(a[0], 0, 50000);
    while (atomic_load_explicit(&done, memory_order_acquire) != seq) { }
    act(ACT_SUM, mine + shared_part);
}
