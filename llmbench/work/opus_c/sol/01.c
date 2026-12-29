#include "bench.h"
static int32_t state = 0, cnt = 0;
void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg == MSG_BUTTON) {
        if (a[0] != state) {
            cnt++;
            if (cnt >= 20) {
                state = a[0]; cnt = 0;
                if (state == 1) act(ACT_PRESS, 1); else act(ACT_RELEASE, 0);
            }
        } else cnt = 0;
    }
}
