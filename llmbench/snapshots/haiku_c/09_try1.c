#include "bench.h"

static int32_t energy = 100;
static int32_t busy_until = 0;

void handle(int msg, const int32_t *a, int32_t now) {
    if (msg == MSG_ENERGY) {
        energy = a[0];
    } else if (msg == MSG_MOUSE) {
        if (energy < 80 && now >= busy_until) {
            int32_t d = a[0];
            int32_t dir = (d >= 0) ? 1 : -1;
            if (abs(d) < 90) {
                act(ACT_POUNCE, dir);
                busy_until = now + 350;
            } else {
                act(ACT_WALK, dir);
            }
        }
    }
}
