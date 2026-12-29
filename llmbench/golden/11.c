#include "bench.h"
static int32_t w[32], n = 0;
void handle(int msg, const int32_t *a, int32_t now) { (void)msg; (void)now;
  w[n % 32] = a[0]; n++;
  if (n % 16 == 0) { int32_t m = w[0], c = n < 32 ? n : 32; for (int k = 1; k < c; k++) if (w[k] > m) m = w[k]; act(ACT_MAX, m); } }
