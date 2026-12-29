#include "bench.h"

static int32_t state = 0;
static int32_t cnt = 0;

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_BUTTON) {
        int32_t s = a[0];
        if (s == state) {
            cnt = 0;
        } else {
            cnt = cnt + 1;
            if (cnt >= 20) {
                state = s;
                cnt = 0;
                if (state == 1) act(ACT_PRESS, 1);
                else act(ACT_RELEASE, 0);
            }
        }
    }
}
