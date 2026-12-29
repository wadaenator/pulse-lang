#include "bench.h"
static int32_t y = 0, hold = 0;
void handle(int msg, const int32_t *a, int32_t now) {
    if (msg == MSG_RAW) {
        int32_t prev = y;
        y = y + (a[0] - y) / 4;
        if (prev < 500 && y >= 500 && now >= hold) { act(ACT_TRIGGER, y); hold = now + 100; }
    }
}
