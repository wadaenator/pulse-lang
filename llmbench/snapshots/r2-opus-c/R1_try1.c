#include "bench.h"

static int32_t on = 0;
static int32_t hi = 0;
static int32_t lo = 0;

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg != MSG_PRESSURE) return;
    int32_t p = a[0];
    if (p > 800) { if (hi < 1000) hi++; } else hi = 0;
    if (p < 700) { if (lo < 1000) lo++; } else lo = 0;
    if (!on && hi >= 5) { on = 1; act(ACT_ALARM, 1); }
    else if (on && lo >= 20) { on = 0; act(ACT_ALARM, 0); }
}
