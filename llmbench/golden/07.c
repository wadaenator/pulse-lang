#include "bench.h"
static int32_t ph = 0, n = 0, w = 0;
void handle(int msg, const int32_t *a, int32_t now) { (void)a; (void)now;
  if (msg == MSG_REQUEST) { w = 1; return; }
  n++;
  if (ph == 0) { if (w && n >= 50) { ph = 1; n = 0; act(ACT_LIGHT, 1); } }
  else if (ph == 1) { if (n >= 20) { ph = 2; n = 0; w = 0; act(ACT_LIGHT, 2); } }
  else if (n >= 40) { ph = 0; n = 0; act(ACT_LIGHT, 0); } }
