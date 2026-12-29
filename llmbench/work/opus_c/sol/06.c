#include "bench.h"
static int32_t last = 0;
void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_SENSORS) {
        int64_t s = ((int64_t)a[2] - a[0]) * 60 / 1000;
        if (a[1] > 700) s = s / 2;
        if ((int32_t)s != last) { last = (int32_t)s; act(ACT_STEER, last); }
    }
}
