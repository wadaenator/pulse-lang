#include "bench.h"
static int32_t last = 0;
void handle(int msg, const int32_t *a, int32_t now) { (void)msg; (void)now;
  int32_t s = (a[2] - a[0]) * 60 / 1000; if (a[1] > 700) s /= 2; if (s != last) { last = s; act(ACT_STEER, s); } }
