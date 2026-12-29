#include "bench.h"

static int32_t on = 0, hi = 0, lo = 0;

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg != MSG_PRESSURE) return;
    int32_t p = a[0];
    hi = p > 800 ? (hi < 1000 ? hi + 1 : hi) : 0;
    lo = p < 700 ? (lo < 1000 ? lo + 1 : lo) : 0;
    if (!on && hi >= 5) { on = 1; act(ACT_ALARM, 1); }
    else if (on && lo >= 20) { on = 0; act(ACT_ALARM, 0); }
}
