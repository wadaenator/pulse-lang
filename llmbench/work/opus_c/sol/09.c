#include "bench.h"
static int32_t energy = 100, busy = 0;
void handle(int msg, const int32_t *a, int32_t now) {
    if (msg == MSG_ENERGY) { energy = a[0]; return; }
    if (msg == MSG_MOUSE) {
        if (energy < 80 && now >= busy) {
            int32_t d = a[0];
            int32_t dir = d >= 0 ? 1 : -1;
            int64_t ad = d < 0 ? -(int64_t)d : d;
            if (ad < 90) { act(ACT_POUNCE, dir); busy = now + 350; }
            else act(ACT_WALK, dir);
        }
    }
}
