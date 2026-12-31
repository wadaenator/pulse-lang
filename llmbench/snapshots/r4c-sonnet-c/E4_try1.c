#include <stdatomic.h>
#include "bench.h"

static inline uint32_t m(uint32_t s, uint32_t j) {
    uint32_t x = s * 33u + (s >> 5) + j;
    uint32_t q = x >> 20;              /* at most 1 below x / 1048573 */
    uint32_t r = x - q * 1048573u;
    return r >= 1048573u ? r - 1048573u : r;
}

#define CAP 32u           /* about 8 ms of work for one core */
#define STEPS 1800u
#define CHUNK 250u        /* core 0's slice per sample, about 35 us on the chip */
#define LATEST_US 19000u

typedef struct { int32_t id, v; uint32_t at; } Job;

static Job ring[CAP];                    /* guarded by the lock */
static unsigned head = 0, tail = 0;      /* guarded by the lock */

/* take the oldest waiting sample if at least min_waiting are queued and it can still make it */
static int take(Job *out, unsigned min_waiting) {
    int got = 0;
    uint32_t t = bench_time_us();
    bench_lock();
    if (head - tail >= min_waiting) {
        while (tail != head && !got) {   /* at most CAP rounds */
            Job j = ring[tail % CAP];
            tail++;
            if ((int32_t)(t - j.at) < (int32_t)(LATEST_US - 1000u)) { *out = j; got = 1; }
        }
    }
    bench_unlock();
    return got;
}

static void emit(const Job *j, uint32_t s) {
    if ((int32_t)(bench_time_us() - j->at) <= (int32_t)LATEST_US)
        act(ACT_OUT, (int32_t)(s % 1000u) * 4096 + (j->id % 4096));
}

void core1_main(void) {
    Job j;
    for (;;) {
        if (!take(&j, 1)) continue;
        uint32_t s = (uint32_t)j.v;
        for (uint32_t i = 0; i < STEPS; i++) s = m(s, i);
        emit(&j, s);
    }
}

/* core 0's own job, worked off in slices; only core 0 touches these */
static Job own;
static uint32_t own_s, own_i;
static int busy = 0;

static void slice(void) {
    if (!busy) {
        if (!take(&own, 3)) return;      /* only help when core 1 is behind */
        own_s = (uint32_t)own.v;
        own_i = 0;
        busy = 1;
    }
    uint32_t end = own_i + CHUNK;
    if (end > STEPS) end = STEPS;
    for (; own_i < end; own_i++) own_s = m(own_s, own_i);
    if (own_i == STEPS) { emit(&own, own_s); busy = 0; }
}

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_TOUCH) {
        act(ACT_ACK, a[0]);
    } else if (msg == MSG_SAMPLE) {
        Job j = { a[0], a[1], bench_time_us() };
        bench_lock();
        if (head - tail == CAP) tail++;  /* drop the oldest */
        ring[head % CAP] = j;
        head++;
        bench_unlock();
        slice();
    }
}
