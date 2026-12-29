#include "bench.h"
static int32_t scene[50] = {
 100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,
 100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100};
static int32_t best = 0, where = 25;
void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_PATCH) {
        int32_t i = a[0], light = a[1];
        if (i < 0 || i >= 50) return;
        int32_t c = 0;
        for (int k = 0; k < 20; k++) {
            int32_t idx = (i + 3*k + 40) % 50;
            c += abs(light - scene[idx]) * (20 - k);
        }
        scene[i] = light;
        if (c > best) { best = c; where = i; }
        if (i == 49) { act(ACT_LOOK, where); best = 0; }
    }
}
