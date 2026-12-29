#include "bench.h"

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_TOUCH) {
        act(ACT_ACK, a[0]);
    } else if (msg == MSG_BLOCK) {
        int64_t base = a[0];
        int64_t s = 0;
        int32_t k;
        for (k = 0; k < 2000; k++) {
            int64_t t = (base + (int64_t)k * k) % 1009;
            s += t * (k % 7 + 1);
        }
        act(ACT_SUM, (int32_t)s);
    }
}
