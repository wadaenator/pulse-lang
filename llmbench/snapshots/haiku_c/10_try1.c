#include "bench.h"

static int32_t scene[50] = {100,100,100,100,100,100,100,100,100,100,
                            100,100,100,100,100,100,100,100,100,100,
                            100,100,100,100,100,100,100,100,100,100,
                            100,100,100,100,100,100,100,100,100,100,
                            100,100,100,100,100,100,100,100,100,100};
static int32_t best = 0;
static int32_t where = 25;

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_PATCH) {
        int32_t i = a[0];
        int32_t light = a[1];
        int32_t contrast = 0;
        int32_t k;
        for (k = 0; k < 20; k++) {
            int32_t idx = (i + 3 * k + 40) % 50;
            int32_t diff = light - scene[idx];
            if (diff < 0) diff = -diff;
            contrast += diff * (20 - k);
        }
        scene[i] = light;
        if (contrast > best) {
            best = contrast;
            where = i;
        }
        if (i == 49) {
            act(ACT_LOOK, where);
            best = 0;
        }
    }
}
