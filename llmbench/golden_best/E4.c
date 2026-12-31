#include <stdatomic.h>
#include "bench.h"
/* Both cores take jobs from one short ring that drops its oldest sample when full (so nothing waits long enough to
   be late). Core 1 does whole jobs. Core 0 only runs inside handle(), so it works in slices that end before the next
   sample is due, and never longer than SLICE_US, so that a touch arriving meanwhile is still answered in time. */
/* One round without a division: q = x / 1048573 exactly for x < 2^26 (all x here are below 35 million), by one
   multiply-high and a shift. M sits in a variable so that the compiler uses a single multiply-subtract. */
#define KQ 67109057u                             /* ceil(2^46 / 1048573) */
static uint32_t mod_m = 1048573u;
#define ROUND(s, j) do { uint32_t x_ = (s) * 33u + ((s) >> 5) + (j); (s) = x_ - ((uint32_t)(((uint64_t)x_ * KQ) >> 32) >> 14) * M; } while (0)
static uint32_t rounds(uint32_t s, uint32_t j, uint32_t end) {   /* end - j is a multiple of 10 */
  uint32_t M = *(volatile uint32_t *)&mod_m;
  while (j != end) { ROUND(s, j); j++; ROUND(s, j); j++; ROUND(s, j); j++; ROUND(s, j); j++; ROUND(s, j); j++;
                     ROUND(s, j); j++; ROUND(s, j); j++; ROUND(s, j); j++; ROUND(s, j); j++; ROUND(s, j); j++; }
  return s;
}
#define W 1800u
#define Q 32u
#define LATEST_US 19000u
#define SLICE_US 70u
typedef struct { int32_t id, v; uint32_t at; } Job;
static Job ring[Q]; static uint32_t head, tail;       /* guarded by the lock */
static int take(Job *j, uint32_t least) {
  int got = 0; bench_lock();
  if (head - tail >= least) { *j = ring[tail % Q]; tail++; got = 1; }
  bench_unlock(); return got;
}
static void finish(const Job *j, uint32_t s) { if (bench_time_us() - j->at <= LATEST_US) act(ACT_OUT, (int32_t)(s % 1000u) * 4096 + j->id % 4096); }
void core1_main(void) {
  Job j;
  for (;;) if (take(&j, 1) && bench_time_us() - j.at < LATEST_US - 500u) finish(&j, rounds((uint32_t)j.v, 0, W));
}
static Job own; static uint32_t own_s, own_j, last_at; static int busy;    /* core 0 only */
void handle(int msg, const int32_t *a, int32_t now) {
  (void)now;
  if (msg == MSG_TOUCH) { act(ACT_ACK, a[0]); return; }
  uint32_t t0 = bench_time_us(), gap = t0 - last_at; last_at = t0;
  bench_lock(); if (head - tail == Q) tail++; ring[head % Q] = (Job){ a[0], a[1], t0 }; head++; bench_unlock();
  uint32_t budget = gap > SLICE_US + 10u ? SLICE_US : gap > 14u ? gap - 10u : 4u;
  while (bench_time_us() - t0 < budget) {
    if (!busy) { if (!take(&own, 2)) return; own_s = (uint32_t)own.v; own_j = 0; busy = 1; }   /* leave the last one to core 1 */
    own_s = rounds(own_s, own_j, own_j + 50u); own_j += 50u;                                  /* about 3 us */
    if (own_j == W) { finish(&own, own_s); busy = 0; }
  }
}
