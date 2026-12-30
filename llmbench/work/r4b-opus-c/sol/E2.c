#include "bench.h"
#include <stdatomic.h>

#define QN 256
static atomic_int q[QN];               /* sample values, slot = index % QN */
static atomic_int q_head = 0;          /* number of samples pushed (core 0 writes) */
static atomic_int rtag[QN];            /* index+1 when rval holds G of that index */
static atomic_int rval[QN];
static int32_t stime[QN];              /* core 0 only: arrival times */

/* protected by bench_lock */
static int32_t commit_n = 0, tot_sum = 0;

static int32_t G(int32_t v) {
    int32_t s = v;
    for (int32_t j = 0; j < 1800; j++)
        s = (s * 33 + s / 32 + j) % 1048573;
    return s % 1000;
}

static void compute_one(int i) {
    int32_t v = atomic_load_explicit(&q[i % QN], memory_order_relaxed);
    int32_t g = G(v);
    atomic_store_explicit(&rval[i % QN], g, memory_order_relaxed);
    atomic_store_explicit(&rtag[i % QN], i + 1, memory_order_release);
}

/* must hold lock; add ready results in order; head = known pushed count */
static void advance_locked(int head) {
    int lim = 0;
    while (commit_n < head && lim < QN &&
           atomic_load_explicit(&rtag[commit_n % QN], memory_order_acquire) == commit_n + 1) {
        tot_sum += atomic_load_explicit(&rval[commit_n % QN], memory_order_relaxed);
        commit_n++;
        lim++;
    }
}

void handle(int msg, const int32_t *a, int32_t now) {
    if (msg == MSG_SAMPLE) {
        int h = atomic_load_explicit(&q_head, memory_order_relaxed);
        atomic_store_explicit(&q[h % QN], a[0], memory_order_relaxed);
        stime[h % QN] = now;
        atomic_store_explicit(&q_head, h + 1, memory_order_release);
    } else if (msg == MSG_QUERY) {
        int h = atomic_load_explicit(&q_head, memory_order_relaxed);
        int c = h, lim = 0;
        while (c > 0 && lim < QN - 1 && stime[(c - 1) % QN] > now - 2) { c--; lim++; }
        int start;
        bench_lock();
        advance_locked(h);
        start = commit_n;
        bench_unlock();
        /* samples that must be counted but core 1 has not finished yet
           (does not happen on the chip, where core 1 keeps up) */
        for (int i = start; i < c; i++)
            if (atomic_load_explicit(&rtag[i % QN], memory_order_acquire) != i + 1)
                compute_one(i);
        int32_t n, t;
        bench_lock();
        advance_locked(h);
        n = commit_n;
        t = tot_sum;
        bench_unlock();
        act(ACT_N, n);
        act(ACT_TOTAL, t);
    }
}

void core1_main(void) {
    int t = 0;
    for (;;) {
        int h = atomic_load_explicit(&q_head, memory_order_acquire);
        if (t >= h) continue;
        if (atomic_load_explicit(&rtag[t % QN], memory_order_acquire) != t + 1)
            compute_one(t);
        bench_lock();
        advance_locked(h);
        if (commit_n > t + 1) t = commit_n; else t = t + 1;
        bench_unlock();
    }
}
