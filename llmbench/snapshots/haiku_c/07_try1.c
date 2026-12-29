#include "bench.h"

#define GREEN 0
#define YELLOW 1
#define RED 2

static int32_t phase = GREEN;
static int32_t waiting = 0;
static int32_t cnt = 0;

static void enter(int32_t p) {
    phase = p;
    cnt = 0;
    act(ACT_LIGHT, p);
}

void handle(int msg, const int32_t *a, int32_t now) {
    (void)a;
    (void)now;
    if (msg == MSG_REQUEST) {
        waiting = 1;
    } else if (msg == MSG_TICK) {
        cnt = cnt + 1;
        if (phase == GREEN) {
            if (waiting && cnt >= 50) enter(YELLOW);
        } else if (phase == YELLOW) {
            if (cnt >= 20) {
                waiting = 0;
                enter(RED);
            }
        } else {
            if (cnt >= 40) enter(GREEN);
        }
    }
}
