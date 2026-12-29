#include "bench.h"
/* Core 0 answers touches at once and hands each block's base to core 1 through its inbox. */
void handle(int msg, const int32_t *a, int32_t now) {
  (void)now;
  if (msg == MSG_TOUCH) act(ACT_ACK, a[0]);
  else bench_send((uint32_t)a[0]);
}
void core1_main(void) {
  uint32_t b;
  for (;;) if (bench_recv(&b)) {
    int32_t s = 0;
    for (int32_t k = 0; k < 2000; k++) s += (((int32_t)b + k * k) % 1009) * (k % 7 + 1);
    act(ACT_SUM, s);
  }
}
