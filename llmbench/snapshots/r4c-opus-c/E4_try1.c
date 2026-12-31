#include "bench.h"

/* Deque shared under bench_lock: core 0 pushes at head; core 1 takes the
   newest (head-1) and discards stale entries from the tail (oldest first). */
#define CAP 512
static int32_t q_id[CAP];
static int32_t q_v[CAP];
static uint32_t q_t[CAP];
static uint32_t head = 0, tail = 0;   /* protected by bench_lock */

#define LIMIT_US 20000u
#define TAKE_MAX_AGE_US 18500u   /* older than this cannot finish in time */
#define OUT_MAX_AGE_US 19500u    /* final check before emitting */

static int32_t G(int32_t v) {
    int32_t s = v;
    for (int32_t j = 0; j < 1800; j++) s = (s * 33 + s / 32 + j) % 1048573;
    return s % 1000;
}

void core1_main(void) {
    for (;;) {
        int have = 0;
        int32_t id = 0, v = 0;
        uint32_t t0 = 0;
        uint32_t nowus = bench_time_us();
        bench_lock();
        while (tail != head && (uint32_t)(nowus - q_t[tail % CAP]) > TAKE_MAX_AGE_US)
            tail++;
        if (tail != head) {
            head--;
            uint32_t i = head % CAP;
            id = q_id[i]; v = q_v[i]; t0 = q_t[i];
            have = 1;
        }
        bench_unlock();
        if (have) {
            int32_t g = G(v);
            if ((uint32_t)(bench_time_us() - t0) <= OUT_MAX_AGE_US)
                act(ACT_OUT, g * 4096 + (id % 4096));
        }
    }
}

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_TOUCH) {
        act(ACT_ACK, a[0]);
    } else if (msg == MSG_SAMPLE) {
        uint32_t t = bench_time_us();
        bench_lock();
        if (head - tail >= CAP) tail++;          /* full: drop the oldest */
        uint32_t i = head % CAP;
        q_id[i] = a[0]; q_v[i] = a[1]; q_t[i] = t;
        head++;
        bench_unlock();
    }
}
