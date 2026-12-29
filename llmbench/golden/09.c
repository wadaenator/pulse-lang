#include "bench.h"
#include <stdlib.h>
static int32_t e = 100, busy = 0;
void handle(int msg, const int32_t *a, int32_t now) {
  if (msg == MSG_ENERGY) { e = a[0]; return; }
  if (e < 80 && now >= busy) { int32_t dir = a[0] >= 0 ? 1 : -1;
    if (abs(a[0]) < 90) { act(ACT_POUNCE, dir); busy = now + 350; } else act(ACT_WALK, dir); } }
