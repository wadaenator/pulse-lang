#include "bench.h"

/* Checksum is spread over clock ticks in small chunks so no message does much work. */
#define CHUNK 50
#define TERMS 2000

static int32_t base_v = 0;
static int32_t k = 0;      /* next term index */
static int32_t sumv = 0;   /* running sum for the current block */
static int pending = 0;    /* 1 while a block's sum is not yet sent */

/* Process up to n terms; send the sum once all terms are done. */
static void step(int n) {
    if (!pending) return;
    while (n-- > 0 && k < TERMS) {
        int32_t b = base_v % 1009;
        if (b < 0) b += 1009;
        int32_t sq = (k * k) % 1009;
        int32_t term = (b + sq) % 1009;
        sumv += term * (k % 7 + 1);
        k++;
    }
    if (k >= TERMS) {
        act(ACT_SUM, sumv);
        pending = 0;
    }
}

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_TOUCH) {
        act(ACT_ACK, a[0]);
    } else if (msg == MSG_BLOCK) {
        if (pending) step(TERMS);   /* should not happen; finish the old block first */
        base_v = a[0];
        k = 0;
        sumv = 0;
        pending = 1;
    } else if (msg == MSG_TICK) {
        step(CHUNK);
    }
}
