#include "bench.h"
static int32_t ex[8] = { -1, -1, -1, -1, -1, -1, -1, -1 };
void handle(int msg, const int32_t *a, int32_t now) {
  if (msg == MSG_START) ex[a[0]] = now + a[1];
  else if (msg == MSG_CANCEL) ex[a[0]] = -1;
  else for (int i = 0; i < 8; i++) if (ex[i] >= 0 && ex[i] <= now) { act(ACT_EXPIRED, i); ex[i] = -1; } }
