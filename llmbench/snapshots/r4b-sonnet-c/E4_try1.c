#include "bench.h"

#define QSIZE 64u          /* about 16 ms of work for one core */
#define BACKLOG 16u        /* core 0 helps only when this many are waiting */
#define SLICE 300u         /* G rounds per sample message on core 0, about 45 us */
#define START_LIMIT 19000u /* core 1: latest age (us) at which to start a G */
#define OUT_LIMIT 19600u   /* latest age (us) at which an out is still sent */

typedef struct {
    int32_t id;
    uint32_t v;
    uint32_t t;            /* arrival, us */
} job_t;

static job_t q[QSIZE];          /* protected by the lock */
static uint32_t head, tail;     /* protected by the lock */

/* core 0's own partly computed job */
static job_t mine;
static uint32_t mine_s, mine_j;
static int busy;

static uint32_t rounds(uint32_t s, uint32_t from, uint32_t to) {
    for (uint32_t j = from; j < to; j++)
        s = (s * 33u + s / 32u + j) % 1048573u;
    return s;
}

static int take(job_t *out, uint32_t min_waiting) {
    int got = 0;
    bench_lock();
    if (head - tail >= min_waiting) {
        *out = q[tail % QSIZE];
        tail++;
        got = 1;
    }
    bench_unlock();
    return got;
}

static void finish(const job_t *job, uint32_t s) {
    if (bench_time_us() - job->t <= OUT_LIMIT)
        act(ACT_OUT, (int32_t)(s % 1000u) * 4096 + job->id % 4096);
}

void core1_main(void) {
    for (;;) {
        job_t job;
        if (take(&job, 1u) && bench_time_us() - job.t <= START_LIMIT)
            finish(&job, rounds(job.v, 0u, 1800u));
    }
}

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_TOUCH) {
        act(ACT_ACK, a[0]);
        return;
    }
    if (msg != MSG_SAMPLE) return;

    job_t in = { a[0], (uint32_t)a[1], bench_time_us() };
    bench_lock();
    if (head - tail >= QSIZE) tail++;   /* full: drop the oldest waiting one */
    q[head % QSIZE] = in;
    head++;
    bench_unlock();

    if (busy && bench_time_us() - mine.t > START_LIMIT) busy = 0;
    if (!busy && take(&mine, BACKLOG)) {
        if (bench_time_us() - mine.t <= START_LIMIT) {
            busy = 1;
            mine_s = mine.v;
            mine_j = 0;
        }
    }
    if (busy) {
        uint32_t to = mine_j + SLICE;
        mine_s = rounds(mine_s, mine_j, to);
        mine_j = to;
        if (mine_j >= 1800u) {
            finish(&mine, mine_s);
            busy = 0;
        }
    }
}
