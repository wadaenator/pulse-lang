#include "bench.h"

/* 0 idle, 1 want length, 2 data, 3 checksum */
static int32_t st = 0;
static int32_t len = 0;
static int32_t got = 0;
static int32_t sum = 0;

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg != MSG_BYTE) return;
    int32_t b = a[0];
    if (b == 255) { st = 1; return; }
    if (st == 1) {
        if (b < 1 || b > 16) { act(ACT_BAD, 0); st = 0; return; }
        len = b; got = 0; sum = 0; st = 2;
    } else if (st == 2) {
        sum += b; got++;
        if (got >= len) st = 3;
    } else if (st == 3) {
        if (b == sum % 255) act(ACT_PACKET, sum);
        else act(ACT_BAD, len);
        st = 0;
    }
}
