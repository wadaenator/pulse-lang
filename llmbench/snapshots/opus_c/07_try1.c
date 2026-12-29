#include "bench.h"
static int32_t phase = 0, waiting = 0, cnt = 0;
static void enter(int32_t p) { phase = p; cnt = 0; act(ACT_LIGHT, p); }
void handle(int msg, const int32_t *a, int32_t now) {
    (void)a; (void)now;
    if (msg == MSG_REQUEST) { waiting = 1; return; }
    if (msg == MSG_TICK) {
        cnt++;
        if (phase == 0) { if (waiting && cnt >= 50) enter(1); }
        else if (phase == 1) { if (cnt >= 20) { waiting = 0; enter(2); } }
        else { if (cnt >= 40) enter(0); }
    }
}
