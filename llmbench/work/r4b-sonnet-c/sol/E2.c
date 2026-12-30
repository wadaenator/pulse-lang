#include <stdatomic.h>
#include "bench.h"

#define QSIZE 256u

static int32_t q[QSIZE];
static atomic_uint head;    /* written by core 0 */
static atomic_uint tail;    /* written by core 1 */
static int32_t N, TOTAL;    /* protected by the lock */

static uint32_t g(uint32_t s) {
    for (uint32_t j = 0; j < 1800u; j++)
        s = (s * 33u + s / 32u + j) % 1048573u;
    return s % 1000u;
}

void core1_main(void) {
    uint32_t t = 0;
    for (;;) {
        if (atomic_load(&head) != t) {
            int32_t v = q[t % QSIZE];
            t++;
            atomic_store(&tail, t);
            int32_t r = (int32_t)g((uint32_t)v);
            bench_lock();
            N += 1;
            TOTAL += r;
            bench_unlock();
        }
    }
}

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_SAMPLE) {
        uint32_t h = atomic_load(&head);
        if (h - atomic_load(&tail) < QSIZE) {   /* core 1 keeps up, so never full */
            q[h % QSIZE] = a[0];
            atomic_store(&head, h + 1u);
        }
    } else if (msg == MSG_QUERY) {
        bench_lock();
        int32_t n = N, total = TOTAL;
        bench_unlock();
        act(ACT_N, n);
        act(ACT_TOTAL, total);
    }
}
