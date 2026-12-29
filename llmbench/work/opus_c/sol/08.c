#include "bench.h"
static int32_t run = 0, prev = -1, ready = 0;
void handle(int msg, const int32_t *a, int32_t now) {
    if (msg == MSG_LOOM) {
        int32_t dir = a[0], rate = a[1];
        if (rate > 60 && dir == prev) run++;
        else run = (rate > 60) ? 1 : 0;
        prev = dir;
        if (run >= 3 && now >= ready) {
            act(ACT_ESCAPE, dir);
            ready = now + 300; run = 0;
        }
    }
}
