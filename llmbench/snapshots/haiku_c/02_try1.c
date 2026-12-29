#include "bench.h"

static int32_t on = 0;

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_TEMP) {
        if (!on && a[0] < 195) {
            on = 1;
            act(ACT_HEATER, 1);
        } else if (on && a[0] > 205) {
            on = 0;
            act(ACT_HEATER, 0);
        }
    }
}
