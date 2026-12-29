#include "bench.h"

static int32_t last = 0;

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_SENSORS) {
        int32_t l = a[0], c = a[1], r = a[2];
        int32_t steer = (r - l) * 60 / 1000;
        if (c > 700) steer = steer / 2;
        if (steer != last) {
            last = steer;
            act(ACT_STEER, steer);
        }
    }
}
