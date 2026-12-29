#include "bench.h"

static int32_t target = 0;
static int32_t sum = 0;
static int32_t prev = 0;

static int32_t clamp(int32_t x, int32_t lo, int32_t hi) {
    if (x < lo) return lo;
    if (x > hi) return hi;
    return x;
}

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_TARGET) {
        target = a[0];
    } else if (msg == MSG_POS) {
        int32_t e = target - a[0];
        sum = clamp(sum + e, -8000, 8000);
        int32_t d = e - prev;
        prev = e;
        int32_t u = 3 * e + sum / 8 + 2 * d;
        u = clamp(u, -1000, 1000);
        act(ACT_MOTOR, u);
    }
}
