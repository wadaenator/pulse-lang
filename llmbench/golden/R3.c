#include "bench.h"
void handle(int msg, const int32_t *a, int32_t now) { (void)now;
  if (msg == MSG_TOUCH) act(ACT_ACK, a[0]);
  else if (msg == MSG_BLOCK) { int32_t s = 0; for (int32_t k = 0; k < 2000; k++) s += ((a[0] + k * k) % 1009) * (k % 7 + 1); act(ACT_SUM, s); } }
