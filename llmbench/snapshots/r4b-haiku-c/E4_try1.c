#include "bench.h"
#include <stdatomic.h>

/* Core 0 answers touches at once and queues samples in a ring.
   Core 1 always takes the newest queued sample, drops all older ones,
   and drops any sample that has already waited too long. */

#define RING 256
#define MASK 255
#define STALE_US 15000u

typedef struct {
    int32_t id;
    int32_t v;
    uint32_t t;   /* arrival time in microseconds */
} samp_t;

static samp_t buf[RING];        /* written by core 0, read by core 1 */
static atomic_int wr;           /* samples written by core 0 */
static atomic_int consumed;     /* slots below this are free for core 0 to reuse */
static int32_t wr_local = 0;    /* core 0 only */
static int32_t id_counter = 0;  /* core 0 only */

static int32_t mm(int32_t s, int32_t j) {
    return (s * 33 + s / 32 + j) % 1048573;
}

static int32_t G(int32_t v) {
    int32_t s = v;
    for (int32_t j = 0; j < 1800; j++) s = mm(s, j);
    return s % 1000;
}

void core1_main(void) {
    int32_t last = 0;
    for (;;) {
        int32_t w = atomic_load(&wr);
        if (w == last) continue;
        samp_t s = buf[(w - 1) & MASK];   /* newest waiting sample */
        last = w;
        atomic_store(&consumed, w);       /* everything older is dropped */
        uint32_t now = bench_time_us();
        if (now - s.t > STALE_US) continue;
        act(ACT_OUT, G(s.v) * 4096 + (s.id % 4096));
    }
}

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_TOUCH) {
        act(ACT_ACK, a[0]);
    } else if (msg == MSG_SAMPLE) {
        int32_t id = id_counter;
        id_counter = id_counter + 1;
        if (wr_local - atomic_load(&consumed) >= RING) return;  /* full: drop */
        samp_t s;
        s.id = id;
        s.v = a[1];
        s.t = bench_time_us();
        buf[wr_local & MASK] = s;
        wr_local = wr_local + 1;
        atomic_store(&wr, wr_local);
    }
}
