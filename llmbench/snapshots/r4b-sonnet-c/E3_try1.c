#include <stdatomic.h>
#include "bench.h"

#define QSIZE 256u

static int32_t q[QSIZE];
static atomic_uint head;    /* written by core 0 */
static atomic_uint tail;    /* written by core 1 */

static uint32_t f(uint32_t s) {
    for (uint32_t j = 0; j < 700u; j++)
        s = (s * 33u + s / 32u + j) % 1048573u;
    return s % 100000u;
}

void core1_main(void) {
    uint32_t t = 0;
    for (;;) {
        if (atomic_load(&head) != t) {
            int32_t v = q[t % QSIZE];
            t++;
            atomic_store(&tail, t);
            act(ACT_OUT, (int32_t)f((uint32_t)v));
        }
    }
}

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg != MSG_SAMPLE) return;
    uint32_t h = atomic_load(&head);
    while (h - atomic_load(&tail) >= QSIZE) { }   /* cannot fill: a burst is 32 */
    q[h % QSIZE] = a[0];
    atomic_store(&head, h + 1u);
}
