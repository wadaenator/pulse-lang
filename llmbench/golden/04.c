#include "bench.h"
static int32_t last = 0, on = 0;
void handle(int msg, const int32_t *a, int32_t now) { (void)a;
  if (msg == MSG_BEAT) { last = now; if (on) { on = 0; act(ACT_ALARM, 0); } }
  else if (!on && now - last >= 50) { on = 1; act(ACT_ALARM, 1); } }
