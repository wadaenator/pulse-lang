#include "bench.h"
static int32_t w[9], n = 0;
void handle(int msg, const int32_t *a, int32_t now) { (void)msg; (void)now;
  w[n % 9] = a[0]; n++;
  if (n % 10 == 0) { int32_t s[9]; for (int i = 0; i < 9; i++) s[i] = w[i];
    for (int i = 1; i < 9; i++) { int32_t x = s[i]; int j = i - 1; while (j >= 0 && s[j] > x) { s[j + 1] = s[j]; j--; } s[j + 1] = x; }
    act(ACT_MEDIAN, s[4]); } }
