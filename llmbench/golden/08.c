#include "bench.h"
static int32_t run = 0, pd = -1, ready = 0;
void handle(int msg, const int32_t *a, int32_t now) { (void)msg;
  if (a[1] > 60 && a[0] == pd) run++; else run = a[1] > 60 ? 1 : 0; pd = a[0];
  if (run >= 3 && now >= ready) { act(ACT_ESCAPE, a[0]); ready = now + 300; run = 0; } }
