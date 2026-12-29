#include "bench.h"
#include <stdlib.h>
static int32_t sc[50] = { [0 ... 49] = 100 }, best = 0, wh = 25;
void handle(int msg, const int32_t *a, int32_t now) { (void)msg; (void)now;
  int32_t i = a[0], l = a[1], c = 0;
  for (int k = 0; k < 20; k++) c += abs(l - sc[(i + 3 * k + 40) % 50]) * (20 - k);
  sc[i] = l; if (c > best) { best = c; wh = i; }
  if (i == 49) { act(ACT_LOOK, wh); best = 0; } }
