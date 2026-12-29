#include "bench.h"
/* Core 0 only queues each sample; core 1 filters them in arrival order. */
void handle(int msg, const int32_t *a, int32_t now) { (void)msg; (void)now; bench_send((uint32_t)a[0]); }
void core1_main(void) {
  uint32_t v;
  for (;;) if (bench_recv(&v)) {
    int32_t s = 0;
    for (int32_t j = 0; j < 100; j++) s += (((int32_t)v + j * j) % 101) * (j % 5 + 1);
    act(ACT_OUT, s);
  }
}
