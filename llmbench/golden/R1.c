#include "bench.h"
static int32_t on = 0, hi = 0, lo = 0;
void handle(int msg, const int32_t *a, int32_t now) { (void)msg; (void)now;
  hi = a[0] > 800 ? hi + 1 : 0; lo = a[0] < 700 ? lo + 1 : 0;
  if (!on && hi >= 5) { on = 1; act(ACT_ALARM, 1); } else if (on && lo >= 20) { on = 0; act(ACT_ALARM, 0); } }
