#include <stdatomic.h>
#include "bench.h"
/* Core 0 publishes the block, both cores sum half, core 0 waits for core 1's half and acts. */
#define K 100000
static inline int32_t mix(int32_t s, int32_t j) { return (s * 33 + s / 32 + j) % 1048573; }
static atomic_int job_seq, job_base, done_seq, half;
static int32_t part(int32_t b, int32_t lo, int32_t hi) { int32_t s = 0; for (int32_t k = lo; k < hi; k++) s += mix(mix(b + k, 7), 7) % 1009; return s; }
void handle(int msg, const int32_t *a, int32_t now) {
  (void)msg; (void)now;
  int seq = atomic_load(&job_seq) + 1;
  atomic_store(&job_base, a[0]); atomic_store(&job_seq, seq);       /* base first, then the sequence number */
  int32_t s = part(a[0], 0, K / 2);
  while (atomic_load(&done_seq) != seq) { }
  act(ACT_SUM, s + atomic_load(&half));
}
void core1_main(void) {
  int seen = 0;
  for (;;) { int seq = atomic_load(&job_seq); if (seq != seen) { atomic_store(&half, part(atomic_load(&job_base), K / 2, K)); atomic_store(&done_seq, seq); seen = seq; } }
}
