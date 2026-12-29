#include "bench.h"

static int32_t run = 0;
static int32_t prev_dir = -1;
static int32_t ready = 0;

void handle(int msg, const int32_t *a, int32_t now) {
    if (msg == MSG_LOOM) {
        int32_t dir = a[0];
        int32_t rate = a[1];
        if (rate > 60 && dir == prev_dir) {
            run = run + 1;
        } else if (rate > 60) {
            run = 1;
        } else {
            run = 0;
        }
        prev_dir = dir;
        if (run >= 3 && now >= ready) {
            act(ACT_ESCAPE, dir);
            ready = now + 300;
            run = 0;
        }
    }
}
