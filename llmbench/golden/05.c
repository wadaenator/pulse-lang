#include "bench.h"
static int32_t s = 0, n = 0;
void handle(int msg, const int32_t *a, int32_t now) { (void)msg; (void)now;
  s += a[0]; if (++n == 8) { act(ACT_AVG, s / 8); s = 0; n = 0; } }
