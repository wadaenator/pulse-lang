#include "bench.h"
static int32_t tg = 0, sum = 0, pe = 0;
static int32_t cl(int32_t x, int32_t lo, int32_t hi) { return x < lo ? lo : x > hi ? hi : x; }
void handle(int msg, const int32_t *a, int32_t now) { (void)now;
  if (msg == MSG_TARGET) { tg = a[0]; return; }
  int32_t e = tg - a[0]; sum = cl(sum + e, -8000, 8000); int32_t d = e - pe; pe = e;
  act(ACT_MOTOR, cl(3 * e + sum / 8 + 2 * d, -1000, 1000)); }
