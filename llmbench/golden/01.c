#include "bench.h"
static int32_t st = 0, n = 0;
void handle(int msg, const int32_t *a, int32_t now) { (void)msg; (void)now;
  if (a[0] != st) { if (++n >= 20) { st = a[0]; n = 0; if (st) act(ACT_PRESS, 1); else act(ACT_RELEASE, 0); } } else n = 0; }
