#include "bench.h"
static int32_t target = 0, sum = 0, prev = 0;
void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_TARGET) { target = a[0]; return; }
    if (msg == MSG_POS) {
        int64_t e = (int64_t)target - a[0];
        int64_t s = (int64_t)sum + e;
        if (s > 8000) s = 8000; if (s < -8000) s = -8000;
        sum = (int32_t)s;
        int64_t d = e - prev;
        prev = (int32_t)e;
        int64_t u = 3*e + sum/8 + 2*d;
        if (u > 1000) u = 1000; if (u < -1000) u = -1000;
        act(ACT_MOTOR, (int32_t)u);
    }
}
